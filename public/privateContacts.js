// A narrow adapter for the typed list_names RPC from zcashname-sdk 0.19.0.
// The endpoint is the published testnet endpoint in both 0.12 and 0.19.
const TESTNET_ENDPOINT = "https://light.zcash.me/zns-testnet";
const MAINNET_ENDPOINT = "https://light.zcash.me/zns-mainnet-test";
const REFRESH_MS = 60_000;
const MAX_AGE_MS = 120_000;
const LIST_LIMIT = 500;
const PAGE_BYTES = 2 * 1024 * 1024;
const SNAPSHOT_BYTES = 8 * 1024 * 1024;
const MAX_ROWS = 10_000;
const NAME = /^[a-z0-9]{1,62}$/;
const MAX_ADDRESS_LENGTH = 512;

function contactCapabilities(chain, mainnetEnabled = false) {
  const available = chain === "test" || (chain === "main" && mainnetEnabled);
  return {
    registryRead: available,
    localSearch: available,
    contactVerification: available,
    contactMonitoring: available,
    signedUpdates: available,
    privacyPolicy: available,
    proposalReview: available,
    broadcast: chain === "test",
  };
}

function contactWalletScope(chain, fingerprint) {
  if (!["main", "test"].includes(chain) || typeof fingerprint !== "string" || !/^[a-z0-9]{16}$/.test(fingerprint)) {
    return undefined;
  }
  return `${chain}.${fingerprint}`;
}

async function readHttpPage(url, signal, request, offset) {
  const reply = await request(url, {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "list_names", params: { limit: LIST_LIMIT, offset } }),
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
      if (bytes > PAGE_BYTES) throw new Error("incomplete");
      chunks.push(value);
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
  return Buffer.concat(chunks).toString("utf8");
}

function decodePage(raw, offset, expectedTotal) {
  const bytes = Buffer.byteLength(raw);
  if (bytes > PAGE_BYTES) throw new Error("incomplete");
  let envelope;
  try {
    envelope = JSON.parse(raw);
  } catch {
    throw new Error("incomplete");
  }
  if (envelope?.error) throw new Error("network");
  const page = envelope?.result;
  if (
    envelope?.jsonrpc !== "2.0" ||
    envelope.id !== 1 ||
    !Array.isArray(page?.items) ||
    page.offset !== offset ||
    page.limit !== LIST_LIMIT ||
    !Number.isSafeInteger(page.total) ||
    page.total < offset ||
    page.total > MAX_ROWS ||
    (expectedTotal !== undefined && expectedTotal !== page.total) ||
    page.items.length !== Math.min(LIST_LIMIT, page.total - offset)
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
  return { entries, bytes, total: page.total };
}

function sameEntries(left, right) {
  return (
    left.size === right.size &&
    [...left].every(([name, row]) => {
      const other = right.get(name);
      return other?.address === row.address && other.expiresAt === row.expiresAt;
    })
  );
}

// list_names has no snapshot version. A multipage candidate is only accepted
// when every page agrees with a second pass in reverse order. This detects
// observed changes; it cannot attest to a server's chain view or hidden churn.
async function collectRegistry(getPage, signal) {
  const pages = [];
  const entries = new Map();
  let total;
  let bytes = 0;
  let requests = 0;
  async function read(offset) {
    signal.throwIfAborted();
    const page = decodePage(await getPage(offset), offset, total);
    signal.throwIfAborted();
    bytes += page.bytes;
    requests++;
    if (bytes > SNAPSHOT_BYTES) throw new Error("incomplete");
    return page;
  }
  for (let offset = 0; total === undefined || offset < total; offset += LIST_LIMIT) {
    const page = await read(offset);
    total = page.total;
    for (const [name, record] of page.entries) {
      if (entries.has(name)) throw new Error("incomplete");
      entries.set(name, record);
    }
    pages.push(page.entries);
  }
  if (pages.length > 1) {
    for (let index = pages.length - 1; index >= 0; index--) {
      const repeated = await read(index * LIST_LIMIT);
      if (!sameEntries(pages[index], repeated.entries)) throw new Error("incomplete");
    }
  }
  return { entries, bytes, requests };
}

async function readRegistry(url, signal, request = fetch) {
  return collectRegistry((offset) => readHttpPage(url, signal, request, offset), signal);
}

function createRegistry({
  load,
  validateAddress,
  accept = () => {},
  now = Date.now,
  interval = REFRESH_MS,
  maxAge = MAX_AGE_MS,
  timeout = 10_000,
  schedule = setInterval,
  cancel = clearInterval,
}) {
  let state = { reason: "disabled" };
  let lastSuccess;
  let timer;
  let run;
  let revision = 0;
  function stop(reason = "disabled") {
    cancel(timer);
    run?.abort();
    run = undefined;
    state = { reason };
    lastSuccess = undefined;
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
      const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(timeout)]);
      const startedAt = now();
      try {
        const { entries } = await load(signal);
        // Address decoding is deterministic for the wallet's network. The
        // preceding complete snapshot already validated unchanged addresses.
        const previous = state.capabilities;
        const capabilities = new Map();
        const addresses = [];
        for (const { address } of entries.values()) {
          if (capabilities.has(address)) continue;
          if (previous?.has(address)) capabilities.set(address, previous.get(address));
          else {
            capabilities.set(address, undefined);
            addresses.push(address);
          }
        }
        for (let i = 0; i < addresses.length; i += 16) {
          signal.throwIfAborted();
          const batch = addresses.slice(i, i + 16);
          const decoded = await Promise.all(batch.map((address) => validateAddress(address)));
          if (!decoded.every(Boolean)) throw new Error("incomplete");
          for (let index = 0; index < batch.length; index++) {
            capabilities.set(batch[index], decoded[index] === true ? undefined : decoded[index]);
          }
        }
        signal.throwIfAborted();
        if (run === lifetime) {
          accept(entries);
          if (
            !state.entries ||
            startedAt < state.at ||
            now() - state.at >= maxAge ||
            !sameEntries(state.entries, entries)
          )
            revision++;
          state = { entries, capabilities, at: startedAt, revision };
          lastSuccess = now();
        }
      } catch (error) {
        if (run === lifetime)
          state = {
            reason: !signal.aborted && ["incomplete", "storage"].includes(error.message) ? error.message : "network",
          };
      } finally {
        loading = false;
      }
    };
    timer = schedule(refresh, interval);
    timer?.unref?.();
    await refresh();
  }
  function describe() {
    const clock = now();
    const kind = state.reason ?? (clock < state.at || clock - state.at >= maxAge ? "stale" : "ready");
    return { kind, lastSuccess };
  }
  function lookup(name) {
    if (typeof name !== "string" || !NAME.test(name)) return { ok: false, reason: "invalid-name" };
    const { kind } = describe();
    if (kind !== "ready") return { ok: false, reason: kind };
    const clock = now();
    const entry = state.entries.get(name);
    if (!entry) return { ok: false, reason: "not-found" };
    if (entry.expiresAt <= clock) return { ok: false, reason: "expired" };
    const capability = state.capabilities.get(entry.address);
    return {
      ok: true,
      address: entry.address,
      syncedAt: state.at,
      revision: state.revision,
      ...(capability && { capability }),
    };
  }
  return { start, stop, lookup, describe };
}

module.exports = {
  TESTNET_ENDPOINT,
  MAINNET_ENDPOINT,
  NAME,
  MAX_ADDRESS_LENGTH,
  readRegistry,
  collectRegistry,
  createRegistry,
  contactCapabilities,
  contactWalletScope,
};

// The proposal and the registry are owned by main. The renderer receives a
// one-use review identifier, while the exact outputs stay here.
function createPaymentGuard({
  registry,
  bindings,
  propose,
  clear,
  confirm,
  authorize,
  id,
  checkPrivacy = () => undefined,
  now = Date.now,
}) {
  let pending;
  const invalidate = () => {
    pending = undefined;
  };
  function inspect(wallet, name, address) {
    const live = registry.lookup(name);
    const lastSuccess = registry.describe?.().lastSuccess;
    if (!live.ok) return { kind: live.reason, ...(lastSuccess && { lastSuccess }) };
    const data = bindings.get(wallet, name);
    const saved = typeof data === "string" ? { address: data } : data;
    const detail = {
      previous: saved?.address,
      ...(lastSuccess && { lastSuccess }),
      ...(saved?.verifiedAt && { verifiedAt: saved.verifiedAt }),
      ...(saved?.verificationMethod && { verificationMethod: saved.verificationMethod }),
      ...(saved?.history?.length && { history: saved.history }),
      current: live.address,
      syncedAt: live.syncedAt,
      fixture: live.fixture,
      revision: live.revision,
      ...(saved?.key && { enrolled: true, sequence: saved.sequence }),
      ...(saved?.shieldedOnly && { shieldedOnly: true }),
    };
    if (!saved) return { kind: "unverified", ...detail };
    if (saved.address !== live.address) return { kind: "changed", ...detail };
    if (saved.interrupted) return { kind: "restored", ...detail };
    const privacy = saved.shieldedOnly && checkPrivacy(live.capability, true);
    if (privacy) return { kind: privacy, ...detail };
    return { kind: address === undefined || address === saved.address ? "matches" : "recipient-changed", ...detail };
  }
  async function verify(wallet, name, independentAddress, validateAddress) {
    const before = registry.lookup(name);
    if (!before.ok || independentAddress !== before.address || !(await validateAddress(independentAddress)))
      return false;
    const after = registry.lookup(name);
    if (!after.ok || before.revision !== after.revision || after.address !== independentAddress) return false;
    bindings.set(wallet, name, independentAddress, after.capability);
    invalidate();
    return true;
  }
  function check(wallet, outputs) {
    const recipients = [];
    const revisions = new Map();
    const shieldedOutputs = [];
    for (const { name, address, amount, memo } of outputs) {
      if (name) {
        const result = inspect(wallet, name, address);
        if (result.kind !== "matches") return { ok: false, status: result, name };
        revisions.set(name, result.revision);
        if (result.shieldedOnly) shieldedOutputs.push(recipients.length);
      }
      recipients.push({ address, amount, memo });
    }
    return { ok: true, revisions, shieldedOutputs, payload: JSON.stringify(recipients) };
  }
  function stillValid(intent) {
    const current = check(intent.wallet, intent.outputs);
    return (
      current.ok &&
      current.shieldedOutputs.length === intent.shieldedOutputs.length &&
      current.shieldedOutputs.every((index, position) => index === intent.shieldedOutputs[position]) &&
      [...current.revisions].every(([name, revision]) => intent.revisions.get(name) === revision)
    );
  }
  async function quote(intent) {
    const result = await propose(intent.payload, intent.shieldedOutputs);
    return typeof result === "number" ? { fee: result } : result;
  }
  async function review(wallet, outputs, owner) {
    invalidate();
    const checked = check(wallet, outputs);
    if (!checked.ok) return checked;
    const intent = { ...checked, wallet, owner, outputs: structuredClone(outputs), token: id(), at: now() };
    try {
      intent.quote = await quote(intent);
    } finally {
      await clear();
    }
    if (!stillValid(intent)) return { ok: false, status: { kind: "stale-review" } };
    pending = intent;
    return { ok: true, token: intent.token, ...intent.quote };
  }
  function cancel(token, owner) {
    if (pending && pending.token === token && pending.owner === owner) invalidate();
  }
  async function execute(wallet, token, outputs, walletStillActive, owner) {
    const intent = pending;
    if (!intent || intent.token !== token || wallet !== intent.wallet || owner !== intent.owner)
      throw new Error("stale-review");
    invalidate();
    const fresh = () => now() >= intent.at && now() - intent.at < 120_000 && walletStillActive() && stillValid(intent);
    if (JSON.stringify(intent.outputs) !== JSON.stringify(outputs) || !fresh()) throw new Error("stale-review");
    if (!(await authorize())) throw new Error("not-authorized");
    if (!fresh()) throw new Error("stale-review");
    try {
      const recreated = await quote(intent);
      if (
        recreated.fee !== intent.quote.fee ||
        JSON.stringify(recreated.pools) !== JSON.stringify(intent.quote.pools) ||
        !fresh()
      )
        throw new Error("stale-review");
      return await confirm(intent.payload);
    } finally {
      await clear();
    }
  }
  return { inspect, verify, review, execute, cancel, invalidate };
}

module.exports.createPaymentGuard = createPaymentGuard;
