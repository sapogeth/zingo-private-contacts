// Each encrypted bucket is scoped to one wallet and network by the caller.
// A legacy string is a verified address. Interruption and history are
// updated only from accepted snapshots or explicit verification actions.
const { destinationStatus, KEY, FINGERPRINT } = require("./signedContactUpdates");

const MAX_CONTACTS = 10_000;
const HISTORY_LIMIT = 12;
const HISTORY_KINDS = new Set(["verified", "signed-accepted", "observed", "missing", "expired"]);

function validContactHistory(history, maxAddressLength) {
  return (
    Array.isArray(history) &&
    history.length <= HISTORY_LIMIT &&
    history.every(
      (event) =>
        event &&
        HISTORY_KINDS.has(event.kind) &&
        Number.isSafeInteger(event.at) &&
        event.at > 0 &&
        event.at <= 8_640_000_000_000_000 &&
        (event.kind === "missing"
          ? event.address === undefined
          : typeof event.address === "string" && event.address.length > 0 && event.address.length <= maxAddressLength),
    )
  );
}

function recordFrom(saved) {
  return typeof saved === "string" ? { address: saved } : saved;
}

function appendHistory(saved, event) {
  return [...(saved?.history ?? []), event].slice(-HISTORY_LIMIT);
}

function createContactSentinel({ read, write, now = Date.now }) {
  const pending = new Map();

  function record(wallet, name) {
    const records = read(wallet);
    const saved = Object.hasOwn(records, name) ? records[name] : undefined;
    return recordFrom(saved);
  }

  function replace(wallet, name, value, clearsWarning = false) {
    const records = read(wallet);
    if (!Object.hasOwn(records, name) && Object.keys(records).length >= MAX_CONTACTS) throw new Error("storage");
    write(wallet, { ...records, [name]: value });
    if (clearsWarning) pending.get(wallet)?.delete(name);
  }

  function save(wallet, name, address, capability) {
    const saved = record(wallet, name);
    const at = now();
    const value = {
      ...saved,
      address,
      verifiedAt: at,
      verificationMethod: "verified",
      history: appendHistory(saved, { kind: "verified", at, address }),
    };
    if (capability) {
      value.shieldedAddress = capability.shieldedReceivers.length > 0;
      value.transparentAddress = !!capability.transparentReceiver;
    } else if (saved?.address !== address) {
      delete value.shieldedAddress;
      delete value.transparentAddress;
    }
    delete value.interrupted;
    replace(wallet, name, value, true);
  }

  // The caller independently checks the fingerprint before confirming enrollment.
  function enroll(wallet, name, publicKey, fingerprint) {
    const saved = record(wallet, name);
    if (
      !saved ||
      typeof publicKey !== "string" ||
      !KEY.test(publicKey) ||
      typeof fingerprint !== "string" ||
      !FINGERPRINT.test(fingerprint)
    )
      return false;
    // Keep the replay floor across explicit key replacement, including a later
    // return to a previous key. A replacement signer starts above this floor.
    const sequence = saved.sequence ?? 0;
    replace(wallet, name, { ...saved, key: publicKey, fingerprint, sequence });
    return true;
  }

  function setShielded(wallet, name, shieldedOnly) {
    const saved = record(wallet, name);
    if (!saved) return false;
    const value = { ...saved };
    if (shieldedOnly) value.shieldedOnly = true;
    else delete value.shieldedOnly;
    replace(wallet, name, value);
    return true;
  }

  function acceptUpdate(wallet, name, address, sequence, capability) {
    const saved = record(wallet, name);
    const at = now();
    const value = {
      ...saved,
      address,
      sequence,
      verifiedAt: at,
      verificationMethod: "signed-accepted",
      history: appendHistory(saved, { kind: "signed-accepted", at, address }),
      shieldedAddress: capability.shieldedReceivers.length > 0,
      transparentAddress: !!capability.transparentReceiver,
    };

    delete value.interrupted;
    replace(wallet, name, value, true);
  }

  function remove(wallet, name) {
    const records = read(wallet);
    if (!Object.hasOwn(records, name)) return false;
    const next = { ...records };
    delete next[name];
    write(wallet, next);
    pending.get(wallet)?.delete(name);
    return true;
  }

  function observe(wallet, entries) {
    const records = read(wallet);
    const clock = now();
    const earlier = pending.get(wallet);
    const observed = new Map();
    for (const [name, raw] of Object.entries(records)) {
      const stored = recordFrom(raw);
      const retry = earlier?.get(name);
      const saved =
        retry?.address === stored.address ? { ...stored, interrupted: true, history: retry.history } : stored;
      const current = entries.get(name);
      if (!saved.interrupted && current?.address === saved.address && current.expiresAt > clock) continue;
      const event = !current
        ? { kind: "missing", at: clock }
        : { kind: current.expiresAt <= clock ? "expired" : "observed", at: clock, address: current.address };
      const last = saved.history?.at(-1);
      if (last?.kind === event.kind && last.address === event.address) {
        if (saved !== stored) observed.set(name, saved);
        continue;
      }
      observed.set(name, { ...saved, interrupted: true, history: appendHistory(saved, event) });
    }
    if (observed.size) {
      // Retry only the observation fields. A protected key or policy may
      // have changed since the failed write.
      pending.set(wallet, new Map([...observed].map(([name, { address, history }]) => [name, { address, history }])));
      write(wallet, { ...records, ...Object.fromEntries(observed) });
    }
    pending.delete(wallet);
  }

  function status(saved, live) {
    if (!live.ok) return live.reason;
    if (!saved) return "unverified";
    if (live.address !== saved.address) return "changed";
    if (saved.interrupted) return "restored";
    if (saved.shieldedOnly) {
      const refusal = destinationStatus(live.capability, true, Math.floor(now() / 1000));
      if (refusal) return refusal;
    }
    return "matches";
  }

  function summary(wallet, lookup, migration = false) {
    const records = read(wallet);
    let matches = 0;
    const attention = [];
    const savedNames = [];
    const counts = {
      enrolled: 0,
      legacy: 0,
      unsupported: 0,
      independenceRequired: 0,
      addressChanges: 0,
      privacyChanges: 0,
    };
    const clock = Math.floor(now() / 1000);
    for (const [name, raw] of Object.entries(records)) {
      const saved = recordFrom(raw);
      const live = lookup(name);
      const kind = status(saved, live);
      if (migration) {
        if (saved.key) counts.enrolled++;
        if (kind === "changed") counts.addressChanges++;
        if (kind === "changed" || kind === "restored") counts.independenceRequired++;
        if (live.ok) {
          if (live.capability?.kind === "legacy-transparent") counts.legacy++;
          if (destinationStatus(live.capability, saved.shieldedOnly, clock)) counts.unsupported++;
          if (
            kind === "changed" &&
            saved.shieldedAddress &&
            live.capability &&
            (live.capability.shieldedReceivers.length === 0 ||
              (saved.transparentAddress === false && live.capability.transparentReceiver))
          )
            counts.privacyChanges++;
        }
      }
      savedNames.push({ name, kind });
      if (kind === "matches") matches++;
      if (
        [
          "changed",
          "restored",
          "expired",
          "not-found",
          "unsupported-address",
          "shielded-required",
          "unknown-capability",
        ].includes(kind)
      )
        attention.push({ name, kind });
    }
    return { monitored: savedNames.length, matches, attention, savedNames, ...(migration && { migration: counts }) };
  }

  return { record, save, remove, observe, summary, status, enroll, setShielded, acceptUpdate };
}

module.exports = { createContactSentinel, validContactHistory };
