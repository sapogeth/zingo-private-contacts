const { webcrypto } = require("node:crypto");

const MAX_FILE = 18_000;
const REVIEW_MS = 120_000;
const KEY = /^[0-9a-f]{80}$/;
const FINGERPRINT = /^[0-9a-f]{64}$/;

async function keyId(key) {
  if (typeof key !== "string" || key.length !== 80 || !KEY.test(key)) return undefined;
  return Buffer.from(await webcrypto.subtle.digest("SHA-256", Buffer.from(key, "hex"))).toString("hex");
}

function destinationStatus(capability, shieldedOnly, seconds) {
  if (!capability || capability.unknown) return "unknown-capability";
  if (
    capability.kind === "sapling" ||
    capability.kind === "tex" ||
    (!capability.shieldedReceivers.includes("orchard") && !capability.transparentReceiver) ||
    capability.expiryHeight !== null ||
    (capability.expiryTime !== null && capability.expiryTime <= seconds)
  )
    return "unsupported-address";
  if (shieldedOnly && !capability.shieldedReceivers.includes("orchard")) return "shielded-required";
  return undefined;
}

function privacyChange(previous, current) {
  if (previous.shieldedReceivers.length === 0) return false;
  return current.shieldedReceivers.length === 0 || (!previous.transparentReceiver && !!current.transparentReceiver);
}

// A stage contains a native-verified result, never renderer-provided claims.
// Scheduler callbacks don't invoke this service or its native verifier.
function createSignedContactUpdates({
  registry,
  sentinel,
  verify,
  id,
  now = Date.now,
  generation,
  invalidate,
  networkForWallet = () => "test",
}) {
  let pending;
  let busy = false;

  function context(wallet, name, update) {
    const live = registry.lookup(name);
    if (!live.ok) return live.reason;
    const saved = sentinel.record(wallet, name);
    if (!saved?.key) return "missing-key";
    if (update.network !== networkForWallet(wallet) || update.name !== name) return "wrong-contact";
    if (update.keyId !== saved.fingerprint) return "wrong-key";
    if (update.sequence <= saved.sequence) return "sequence";
    if (update.previous !== saved.address || update.destination !== live.address || saved.address === live.address)
      return "address-mismatch";
    const seconds = Math.floor(now() / 1000);
    if (update.expiresAt <= seconds) return "update-expired";
    if (update.issuedAt > seconds) return "update-time";
    return destinationStatus(update.destinationCapability, saved.shieldedOnly, seconds);
  }

  async function stage(wallet, name, owner, getInput) {
    if (busy) return { ok: false, error: "update-busy" };
    busy = true;
    pending = undefined;
    const generationAtStart = generation();
    try {
      const live = registry.lookup(name);
      if (!live.ok) return { ok: false, error: live.reason };
      const saved = sentinel.record(wallet, name);
      if (!saved?.key) return { ok: false, error: "missing-key" };
      const input = await getInput();
      if (input === undefined) return { ok: false, error: "update-canceled" };
      if (typeof input !== "string" || Buffer.byteLength(input) > MAX_FILE) return { ok: false, error: "oversized" };
      if (generation() !== generationAtStart) return { ok: false, error: "stale-review" };
      const result = await verify(input, saved.key);
      if (!result.ok) return result;
      const { update } = result;
      if (generation() !== generationAtStart || registry.lookup(name).revision !== live.revision)
        return { ok: false, error: "stale-review" };
      const error = context(wallet, name, update);
      if (error) return { ok: false, error, ...(error === "shielded-required" && { signatureVerified: true }) };
      const token = id();
      pending = {
        wallet,
        name,
        owner,
        generation: generationAtStart,
        revision: live.revision,
        at: now(),
        token,
        update,
      };
      return { ok: true, token, update };
    } finally {
      busy = false;
    }
  }

  function fresh(wallet, token, owner) {
    const review = pending;
    const clock = now();
    if (
      !review ||
      review.wallet !== wallet ||
      review.owner !== owner ||
      review.token !== token ||
      review.generation !== generation() ||
      clock < review.at ||
      clock - review.at >= REVIEW_MS ||
      registry.lookup(review.name).revision !== review.revision
    )
      return undefined;
    return context(wallet, review.name, review.update) ? undefined : review;
  }

  async function accept(wallet, token, owner, confirm) {
    const review = fresh(wallet, token, owner);
    if (!review) return { ok: false, error: "stale-review" };
    if (!(await confirm(review.update))) {
      if (pending === review) pending = undefined;
      return { ok: false, error: "update-canceled" };
    }
    if (fresh(wallet, token, owner) !== review) return { ok: false, error: "stale-review" };
    pending = undefined;
    sentinel.acceptUpdate(
      wallet,
      review.name,
      review.update.destination,
      review.update.sequence,
      review.update.destinationCapability,
    );
    invalidate();
    return { ok: true };
  }

  return {
    stage,
    accept,
    cancel(token, owner) {
      if (pending?.token === token && pending.owner === owner) pending = undefined;
    },
    clear() {
      pending = undefined;
    },
    available(wallet, owner) {
      return pending && fresh(wallet, pending.token, owner) ? 1 : 0;
    },
  };
}

module.exports = { createSignedContactUpdates, destinationStatus, privacyChange, keyId, KEY, FINGERPRINT, MAX_FILE };
