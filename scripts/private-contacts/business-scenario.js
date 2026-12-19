const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createServer } = require("node:http");
const { once } = require("node:events");
const { execFileSync } = require("node:child_process");
const { createContactSentinel } = require("../../public/contactSentinel");
const { createRegistry, readRegistry, createPaymentGuard } = require("../../public/privateContacts");
const { createSignedContactUpdates, privacyChange, keyId } = require("../../public/signedContactUpdates");
const { sentinelRows, rpcReply } = require("./fixtures");

const project = path.resolve(__dirname, "../..");
const cli = path.join(
  project,
  "native/target/release/examples",
  process.platform === "win32" ? "contact_key.exe" : "contact_key",
);

async function businessScenario() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "zingo-judge-"));
  const fixtures = path.join(temp, "public");
  const native = require("../../src/native.node");
  const capability = async (address) => {
    const result = JSON.parse(await native.contact_capability(address, "test"));
    return result.ok && result.capability;
  };
  const { publicKey, fingerprint } = JSON.parse(
    execFileSync(cli, ["business-fixture", fixtures], { encoding: "utf8" }),
  );
  const read = (name) => fs.readFileSync(path.join(fixtures, name + ".zcontact"), "utf8");
  const changed = ["valid", "valid-2", "valid-3"].map((name) => JSON.parse(read(name)));
  let active = sentinelRows().filter(({ name }) => !["alice", "bob", "max"].includes(name));
  active = [
    ...changed.map((record) => ({ name: record.name, address: record.previous, expires_at: "4102444800" })),
    ...active,
  ];
  const initial = active;
  const next = initial.map((row) => {
    const update = changed.find((record) => record.name === row.name);
    return update ? { ...row, address: update.destination } : row;
  });
  const traces = [];
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    traces.push(JSON.parse(raw));
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(rpcReply(active)));
  });
  const buckets = new Map();
  let storageUnavailable = false;
  const storage = {
    read(wallet) {
      if (storageUnavailable) throw new Error("storage");
      return buckets.get(wallet) ?? {};
    },
    write: (wallet, records) => buckets.set(wallet, structuredClone(records)),
  };
  const wallet = "isolated";
  let sentinel = createContactSentinel(storage);
  let registry;
  let tick;
  let id = 0;
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    registry = createRegistry({
      load: (signal) => readRegistry(`http://127.0.0.1:${server.address().port}/testnet`, signal),
      validateAddress: capability,
      accept: (entries) => sentinel.observe(wallet, entries),
      schedule: (refresh) => {
        tick = refresh;
      },
    });
    const guard = createPaymentGuard({
      registry,
      bindings: { get: (...args) => sentinel.record(...args), set: (...args) => sentinel.save(...args) },
      propose: async () => 10_000,
      clear: async () => {},
      confirm: () => assert.fail("No payment may execute in the organizational walkthrough"),
      authorize: () => assert.fail("A rejected review must never authorize payment"),
      id: () => String(++id),
    });
    const verify = async (input, key) => JSON.parse(await native.verify_contact_update(input, key));
    const service = createSignedContactUpdates({
      registry,
      sentinel,
      verify,
      generation: () => 1,
      invalidate: guard.invalidate,
      id: () => String(++id),
    });
    const owner = 1;
    const stage = (name, file) => service.stage(wallet, name, owner, async () => read(file));
    const outputs = (address) => [{ name: "alice", address, amount: 25000 }];
    const accept = (token) => service.accept(wallet, token, owner, async () => true);

    await registry.start();
    const [legitimate, unverified, downgrade] = changed;
    assert.equal(guard.inspect(wallet, "alice").kind, "unverified", "No trust on an empty device");
    assert.equal(await guard.verify(wallet, "alice", legitimate.previous, capability), true);
    for (const row of initial.slice(1))
      sentinel.save(wallet, row.name, row.address, registry.lookup(row.name).capability);
    assert.equal(await keyId(publicKey), fingerprint);
    sentinel.enroll(wallet, legitimate.name, publicKey, fingerprint);
    sentinel.enroll(wallet, downgrade.name, publicKey, fingerprint);
    assert.equal(guard.inspect("new-or-other-profile", "alice").kind, "unverified");
    assert.equal(createContactSentinel(storage).record(wallet, "alice").fingerprint, fingerprint);
    const old = await guard.review(wallet, outputs(legitimate.previous), owner);
    assert.equal(old.ok, true);
    active = next;
    await tick();
    await assert.rejects(
      guard.execute(wallet, old.token, outputs(legitimate.previous), () => true, owner),
      /stale-review/,
    );
    active = initial;
    await tick();
    sentinel = createContactSentinel(storage);
    assert.equal(guard.inspect(wallet, "alice").kind, "restored");
    active = next;
    await tick();

    assert.equal((await stage("alice", "invalid")).error, "invalid-signature");
    assert.equal((await verify(read("valid"), "01".repeat(40))).error, "wrong-key");
    const unsigned = await stage(unverified.name, "valid-2");
    assert.equal(unsigned.error, "missing-key");
    assert.equal(guard.inspect(wallet, unverified.name).kind, "changed");
    const privacy = await stage(downgrade.name, "valid-3");
    assert.ok(privacy.ok);
    assert.ok(privacyChange(privacy.update.previousCapability, privacy.update.destinationCapability));
    service.cancel(privacy.token, owner);
    sentinel.setShielded(wallet, downgrade.name, true);
    assert.equal((await stage(downgrade.name, "valid-3")).error, "shielded-required");
    const pending = await stage(legitimate.name, "valid");
    assert.ok(pending.ok);
    const summary = sentinel.summary(wallet, registry.lookup);
    const aggregate = {
      totalMonitoredContacts: summary.monitored,
      unchangedVerifiedContacts: summary.matches,
      pendingSignedUpdates: service.available(wallet, owner),
      unverifiedDestinationChanges: Number(unsigned.error === "missing-key"),
      privacyWarnings: Number(privacyChange(privacy.update.previousCapability, privacy.update.destinationCapability)),
      additionalResolverQueries: traces.length - 4,
    };
    assert.deepEqual(Object.values(aggregate), [100, 97, 1, 1, 1, 0]);
    assert.deepEqual(
      traces.map(({ method, params }) => ({ method, params })),
      Array(4).fill({ method: "list_names", params: { limit: 500, offset: 0 } }),
    );

    assert.equal((await guard.review(wallet, outputs(legitimate.destination), owner)).status.kind, "changed");
    assert.ok((await accept(pending.token)).ok);
    assert.equal((await stage(legitimate.name, "valid")).error, "sequence");
    const fresh = await guard.review(wallet, outputs(legitimate.destination), owner);
    assert.ok(fresh.ok);
    guard.cancel(fresh.token, owner);
    assert.equal(guard.inspect(wallet, unverified.name).kind, "changed");
    storageUnavailable = true;
    await tick();
    assert.equal(guard.inspect(wallet, "alice").kind, "storage");
    storageUnavailable = false;
    await tick();
    assert.equal(guard.inspect(wallet, "alice").kind, "matches");
    assert.equal(guard.inspect("empty-vault", "alice").kind, "unverified");
    const otherKey = "11".repeat(40);
    sentinel.enroll(wallet, "alice", otherKey, await keyId(otherKey));
    assert.equal(sentinel.record(wallet, "alice").sequence, 1);
    assert.equal((await stage("alice", "valid")).error, "wrong-key");
    return { provenance: "Synthetic business scenario with local native Bonsai verification; no payments", aggregate };
  } finally {
    registry?.stop();
    if (server.listening) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

if (require.main === module)
  businessScenario()
    .then((result) => console.log(JSON.stringify(result, null, 2)))
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });

module.exports = { businessScenario, cli };
