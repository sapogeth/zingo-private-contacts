// Each encrypted bucket is scoped to one wallet and network by the caller.
// A legacy string is a verified address. The one additional bit remembers
// that a complete snapshot showed a different, missing, or expired binding.
const { destinationStatus, KEY, FINGERPRINT } = require("./signedContactUpdates");

const MAX_CONTACTS = 10_000;

function recordFrom(saved) {
  return typeof saved === "string" ? { address: saved } : saved;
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
    const value = { ...saved, address, verifiedAt: now() };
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
    const value = {
      ...saved,
      address,
      sequence,
      verifiedAt: now(),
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
    for (const [name, saved] of Object.entries(records)) {
      const address = typeof saved === "string" ? saved : saved.address;
      const current = entries.get(name);
      if (
        !saved.interrupted &&
        (earlier?.get(name) === address || !current || current.address !== address || current.expiresAt <= clock)
      )
        observed.set(name, address);
    }
    if (observed.size) {
      // A failed write blocks the registry. Retry the observed marks even
      // when the next snapshot has already reverted to the saved address.
      pending.set(wallet, observed);
      const changes = Object.fromEntries(
        [...observed].map(([name, address]) => [name, { ...recordFrom(records[name]), address, interrupted: true }]),
      );
      write(wallet, { ...records, ...changes });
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

module.exports = { createContactSentinel };
