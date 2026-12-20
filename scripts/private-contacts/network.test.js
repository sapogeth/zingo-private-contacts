const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createContactSentinel } = require("../../public/contactSentinel");
const {
  contactCapabilities,
  contactWalletScope,
  createRegistry,
  createPaymentGuard,
} = require("../../public/privateContacts");
const { createSignedContactUpdates, keyId } = require("../../public/signedContactUpdates");

test("Mainnet is opt-in with proposal review and without named execution", () => {
  assert.ok(Object.values(contactCapabilities("main")).every((capability) => !capability));
  const { broadcast, ...review } = contactCapabilities("main", true);
  assert.equal(broadcast, false);
  assert.ok(Object.values(review).every(Boolean));
  assert.ok(Object.values(contactCapabilities("test")).every(Boolean));
  assert.ok(Object.values(contactCapabilities("regtest", true)).every((capability) => !capability));
});

test("network switches retire old loads, reviews and applicable contact signatures", async () => {
  const buckets = new Map();
  const now = 1_800_000_000_000;
  const fingerprint = "a".repeat(16);
  const testWallet = contactWalletScope("test", fingerprint);
  const mainWallet = contactWalletScope("main", fingerprint);
  assert.equal(testWallet, `test.${fingerprint}`, "preserve legacy Testnet bucket suffix");
  let activeWallet = testWallet;
  let network = "test";
  let generation = 0;
  let releaseObsolete;
  let next;
  let token = 0;
  const rows = (address) => new Map([["alice", { address, expiresAt: Infinity }]]);
  const capability = {
    kind: "unified",
    shieldedReceivers: ["orchard"],
    transparentReceiver: null,
    expiryHeight: null,
    expiryTime: null,
  };
  const sentinel = createContactSentinel({
    read: (scope) => buckets.get(scope) ?? {},
    write: (scope, records) => buckets.set(scope, records),
    now: () => now,
  });
  const registry = createRegistry({
    load: () => next,
    validateAddress: async (address, selectedNetwork = network) =>
      new Set([`${selectedNetwork}-fixture-a`, `${selectedNetwork}-fixture-b`]).has(address) && capability,
    accept: (entries) => sentinel.observe(activeWallet, entries),
    schedule: () => {},
    cancel: () => {},
  });
  const guard = createPaymentGuard({
    registry,
    bindings: { get: sentinel.record, set: sentinel.save },
    propose: async () => 10_000,
    clear: async () => {},
    confirm: () => assert.fail("stale review must never execute"),
    authorize: () => assert.fail("stale review must never ask for spending authority"),
    id: () => String(++token),
  });
  next = { entries: rows("test-fixture-a") };
  await registry.start();
  assert.equal(await guard.verify(testWallet, "alice", "test-fixture-a", async () => true), true);
  const spendingPlan = [{ name: "alice", address: "test-fixture-a", amount: 2000 }];
  const review = await guard.review(testWallet, spendingPlan, 1);
  next = new Promise((resolve) => {
    releaseObsolete = resolve;
  });
  const obsolete = registry.start();
  guard.invalidate();
  generation++;
  activeWallet = mainWallet;
  network = "main";
  next = { entries: rows("main-fixture-a") };
  await registry.start();
  releaseObsolete({ entries: rows("test-fixture-obsolete") });
  await obsolete;
  assert.equal(registry.lookup("alice").address, "main-fixture-a");
  await assert.rejects(
    guard.execute(mainWallet, review.token, spendingPlan, () => true, 1),
    /stale-review/,
  );
  assert.equal(guard.inspect(mainWallet, "alice").kind, "unverified");
  assert.equal(sentinel.record(testWallet, "alice").address, "test-fixture-a");
  assert.equal(sentinel.record(testWallet, "alice").verifiedAt, now);
  assert.equal(await guard.verify(mainWallet, "alice", "main-fixture-a", async () => true), true);
  const key = "aa".repeat(40);
  const keyFingerprint = await keyId(key);
  sentinel.enroll(mainWallet, "alice", key, keyFingerprint);
  assert.equal(sentinel.record(testWallet, "alice").key, undefined);
  next = { entries: rows("main-fixture-b") };
  await registry.start();
  const service = createSignedContactUpdates({
    registry,
    sentinel,
    now: () => now,
    generation: () => generation,
    invalidate: guard.invalidate,
    networkForWallet: (scope) => (scope === activeWallet ? network : undefined),
    id: () => String(++token),
    verify: async (signedNetwork) => ({
      ok: true,
      update: {
        network: signedNetwork,
        name: "alice",
        keyId: keyFingerprint,
        previous: "main-fixture-a",
        destination: "main-fixture-b",
        sequence: 1,
        issuedAt: now / 1000 - 1,
        expiresAt: now / 1000 + 3,
        destinationCapability: capability,
      },
    }),
  });
  assert.equal((await service.stage(mainWallet, "alice", 1, async () => "test")).error, "wrong-contact");
  const signed = await service.stage(mainWallet, "alice", 1, async () => "main");
  assert.ok(signed.ok);
  assert.ok((await service.accept(mainWallet, signed.token, 1, async () => true)).ok);
  assert.equal(sentinel.record(mainWallet, "alice").address, "main-fixture-b");
  assert.equal(sentinel.record(testWallet, "alice").address, "test-fixture-a");
  registry.stop();
});
