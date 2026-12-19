// A narrow adapter for the typed list_names RPC from zcashname-sdk 0.19.0.
// The endpoint is the published testnet endpoint in both 0.12 and 0.19.
const TESTNET_ENDPOINT = "https://light.zcash.me/zns-testnet";
const REFRESH_MS = 60_000;
const MAX_AGE_MS = 120_000;
const LIST_LIMIT = 500;
const MAX_BYTES = 2 * 1024 * 1024;
const NAME = /^[a-z0-9]{1,62}$/;
const MAX_ADDRESS_LENGTH = 512;

async function readRegistry(url, signal, request = fetch) {
  const reply = await request(url, {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "list_names", params: { limit: LIST_LIMIT, offset: 0 } }),
    signal,
  });
  if (!reply.ok || !reply.body) throw new Error("network");
  const reader = reply.body.getReader();
  const chunks = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) throw new Error("incomplete");
      chunks.push(value);
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
  let envelope;
  try {
    envelope = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new Error("incomplete");
  }
  if (envelope?.error) throw new Error("network");
  const page = envelope?.result;
  if (
    envelope?.jsonrpc !== "2.0" ||
    envelope.id !== 1 ||
    !Array.isArray(page?.items) ||
    page.offset !== 0 ||
    page.limit !== LIST_LIMIT ||
    !Number.isSafeInteger(page.total) ||
    page.total !== page.items.length ||
    page.total > LIST_LIMIT
  )
    throw new Error("incomplete");
  const entries = new Map();
  for (const item of page.items) {
    const expiry = item?.expires_at;
    const seconds = typeof expiry === "string" && /^\d{1,12}$/.test(expiry) ? Number(expiry) : expiry;
    if (
      typeof item?.name !== "string" ||
      !NAME.test(item.name) ||
      entries.has(item.name) ||
      typeof item.address !== "string" ||
      item.address.length > MAX_ADDRESS_LENGTH ||
      (expiry !== "none" && (!Number.isSafeInteger(seconds) || seconds <= 0))
    )
      throw new Error("incomplete");
    entries.set(item.name, { address: item.address, expiresAt: expiry === "none" ? Infinity : seconds * 1000 });
  }
  return { entries, bytes };
}

function createRegistry({
  load,
  validateAddress,
  now = Date.now,
  interval = REFRESH_MS,
  schedule = setInterval,
  cancel = clearInterval,
}) {
  let state = { reason: "disabled" };
  let timer;
  let run;
  let revision = 0;
  function stop(reason = "disabled") {
    cancel(timer);
    run?.abort();
    run = undefined;
    state = { reason };
    revision++;
  }
  async function start() {
    stop("waiting");
    const lifetime = new AbortController();
    run = lifetime;
    let loading = false;
    const refresh = async () => {
      if (loading) return;
      loading = true;
      const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(10_000)]);
      const startedAt = now();
      try {
        const { entries } = await load(signal);
        // Validate every published destination before replacing the snapshot.
        const records = [...entries.values()];
        for (let i = 0; i < records.length; i += 16) {
          signal.throwIfAborted();
          const valid = await Promise.all(records.slice(i, i + 16).map(({ address }) => validateAddress(address)));
          if (!valid.every(Boolean)) throw new Error("incomplete");
        }
        signal.throwIfAborted();
        if (run === lifetime) state = { entries, at: startedAt, revision: ++revision };
      } catch (error) {
        if (run === lifetime)
          state = { reason: !signal.aborted && error.message === "incomplete" ? "incomplete" : "network" };
      } finally {
        loading = false;
      }
    };
    timer = schedule(refresh, interval);
    timer?.unref?.();
    await refresh();
  }
  function lookup(name) {
    if (typeof name !== "string" || !NAME.test(name)) return { ok: false, reason: "invalid-name" };
    if (state.reason) return { ok: false, reason: state.reason };
    const clock = now();
    if (clock < state.at || clock - state.at >= MAX_AGE_MS) return { ok: false, reason: "stale" };
    const entry = state.entries.get(name);
    if (!entry) return { ok: false, reason: "not-found" };
    if (entry.expiresAt <= clock) return { ok: false, reason: "expired" };
    return { ok: true, address: entry.address, syncedAt: state.at, revision: state.revision };
  }
  return { start, stop, lookup };
}

module.exports = { TESTNET_ENDPOINT, NAME, MAX_ADDRESS_LENGTH, readRegistry, createRegistry };

// The proposal and the registry are owned by main. The renderer receives a
// one-use review identifier, while the exact outputs stay here.
function createPaymentGuard({ registry, bindings, propose, clear, confirm, authorize, id, now = Date.now }) {
  let pending;
  const invalidate = () => {
    pending = undefined;
  };
  function inspect(wallet, name, address) {
    const live = registry.lookup(name);
    if (!live.ok) return { kind: live.reason };
    const saved = bindings.get(wallet, name);
    const detail = {
      current: live.address,
      previous: saved,
      syncedAt: live.syncedAt,
      fixture: live.fixture,
      revision: live.revision,
    };
    if (!saved) return { kind: "unverified", ...detail };
    if (saved !== live.address) return { kind: "changed", ...detail };
    return { kind: address === saved ? "matches" : "recipient-changed", ...detail };
  }
  async function verify(wallet, name, independentAddress, validateAddress) {
    const before = registry.lookup(name);
    if (!before.ok || independentAddress !== before.address || !(await validateAddress(independentAddress)))
      return false;
    const after = registry.lookup(name);
    if (!after.ok || before.revision !== after.revision || after.address !== independentAddress) return false;
    bindings.set(wallet, name, independentAddress);
    invalidate();
    return true;
  }
  function check(wallet, outputs) {
    const recipients = [];
    const revisions = new Map();
    for (const { name, address, amount, memo } of outputs) {
      if (name) {
        const result = inspect(wallet, name, address);
        if (result.kind !== "matches") return { ok: false, status: result, name };
        revisions.set(name, result.revision);
      }
      recipients.push({ address, amount, memo });
    }
    return { ok: true, revisions, payload: JSON.stringify(recipients) };
  }
  function stillValid(intent) {
    const current = check(intent.wallet, intent.outputs);
    return current.ok && [...current.revisions].every(([name, revision]) => intent.revisions.get(name) === revision);
  }
  async function review(wallet, outputs) {
    invalidate();
    const checked = check(wallet, outputs);
    if (!checked.ok) return checked;
    const intent = { ...checked, wallet, outputs: structuredClone(outputs), token: id(), at: now() };
    try {
      intent.fee = await propose(intent.payload);
    } finally {
      await clear();
    }
    if (!stillValid(intent)) return { ok: false, status: { kind: "stale-review" } };
    pending = intent;
    return { ok: true, token: intent.token, fee: intent.fee };
  }
  async function execute(wallet, token, outputs, walletStillActive) {
    const intent = pending;
    if (!intent || intent.token !== token || wallet !== intent.wallet) throw new Error("stale-review");
    invalidate();
    const fresh = () => now() >= intent.at && now() - intent.at < 120_000 && walletStillActive() && stillValid(intent);
    if (JSON.stringify(intent.outputs) !== JSON.stringify(outputs) || !fresh()) throw new Error("stale-review");
    if (!(await authorize())) throw new Error("not-authorized");
    if (!fresh()) throw new Error("stale-review");
    try {
      if ((await propose(intent.payload)) !== intent.fee || !fresh()) throw new Error("stale-review");
      return await confirm(intent.payload);
    } finally {
      await clear();
    }
  }
  return { inspect, verify, review, execute, invalidate };
}

module.exports.createPaymentGuard = createPaymentGuard;
