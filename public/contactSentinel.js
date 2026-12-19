// Each encrypted bucket is scoped to one wallet and network by the caller.
// A legacy string is a verified address. The one additional bit remembers
// that a complete snapshot showed a different, missing, or expired binding.
const MAX_CONTACTS = 10_000;

function createContactSentinel({ read, write, now = Date.now }) {
  const pending = new Map();

  function record(wallet, name) {
    const records = read(wallet);
    const saved = Object.hasOwn(records, name) ? records[name] : undefined;
    return typeof saved === "string" ? { address: saved } : saved;
  }

  function save(wallet, name, address) {
    const records = read(wallet);
    if (!Object.hasOwn(records, name) && Object.keys(records).length >= MAX_CONTACTS) throw new Error("storage");
    write(wallet, { ...records, [name]: { address } });
    pending.get(wallet)?.delete(name);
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
        [...observed].map(([name, address]) => [name, { address, interrupted: true }]),
      );
      write(wallet, { ...records, ...changes });
    }
    pending.delete(wallet);
  }

  function status(saved, live) {
    if (!live.ok) return live.reason;
    if (!saved) return "unverified";
    if (live.address !== saved.address) return "changed";
    return saved.interrupted ? "restored" : "matches";
  }

  function summary(wallet, lookup) {
    const records = read(wallet);
    let matches = 0;
    const attention = [];
    const savedNames = [];
    for (const [name, saved] of Object.entries(records)) {
      const kind = status(typeof saved === "string" ? { address: saved } : saved, lookup(name));
      savedNames.push({ name, kind });
      if (kind === "matches") matches++;
      if (["changed", "restored", "expired", "not-found"].includes(kind)) attention.push({ name, kind });
    }
    return { monitored: savedNames.length, matches, attention, savedNames };
  }

  return { record, save, remove, observe, summary, status };
}

module.exports = { createContactSentinel };
