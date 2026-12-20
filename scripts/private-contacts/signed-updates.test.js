const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { test } = require("node:test");
const { createContactSentinel } = require("../../public/contactSentinel");
const { createPaymentGuard, createRegistry } = require("../../public/privateContacts");
const {
  createSignedContactUpdates,
  destinationStatus,
  privacyChange,
  keyId,
  MAX_FILE,
} = require("../../public/signedContactUpdates");
const { A, B, C } = require("./fixtures");

const key = "ab".repeat(40);
const replacement = "23".repeat(40);
const digest = (hex) => createHash("sha256").update(Buffer.from(hex, "hex")).digest("hex");
const wallet = "test:demo";
const second = "test:other";
const now = 1_800_000_000_000;
const pub = {
  kind: "legacy-transparent",
  shieldedReceivers: [],
  transparentReceiver: "p2pkh",
  unknown: false,
  expiryHeight: null,
  expiryTime: null,
};
const shielded = { ...pub, kind: "unified", shieldedReceivers: ["orchard"], transparentReceiver: null };

function harness() {
  const storage = new Map();
  let fails = false;
  let time = now;
  let epoch = 0;
  let nextToken = 0;
  let nativeCalls = 0;
  let invalidations = 0;
  let mode = { ok: true, address: B, revision: 2, capability: pub };
  let rows;
  const config = {
    read: (owner) => storage.get(owner) ?? {},
    write: (owner, records) => {
      if (fails) throw new Error("storage");
      storage.set(owner, structuredClone(records));
    },
    now: () => time,
  };
  const sentinel = createContactSentinel(config);
  sentinel.save(wallet, "alice", A, shielded);
  assert.equal(sentinel.enroll(wallet, "alice", key, digest(key)), true);
  const registry = { lookup: () => mode };
  const update = {
    name: "alice",
    network: "test",
    keyId: digest(key),
    previous: A,
    destination: B,
    sequence: 1,
    issuedAt: now / 1000 - 1,
    expiresAt: now / 1000 + 600,
    previousCapability: shielded,
    destinationCapability: pub,
    verifyMs: 0.5,
  };
  const service = createSignedContactUpdates({
    registry,
    sentinel,
    verify: async (raw, pinned) => {
      nativeCalls++;
      if (raw === "invalid") return { ok: false, error: "invalid-signature" };
      if (rows) await rows;
      assert.equal(pinned, key);
      return { ok: true, update: { ...update, ...JSON.parse(raw) } };
    },
    now: () => time,
    id: () => String(++nextToken),
    generation: () => epoch,
    invalidate: () => {
      invalidations++;
    },
  });
  return {
    sentinel,
    config,
    service,
    registry,
    update,
    stage: (raw = {}, scope = wallet) =>
      service.stage(scope, "alice", 5, async () => (typeof raw === "string" ? raw : JSON.stringify(raw))),
    allow: (token, scope = wallet) => service.accept(scope, token, 5, async () => true),
    switch: () => {
      epoch++;
    },
    set: (value) => {
      mode = value;
    },
    clock: (value) => {
      time = value;
    },
    fail: () => {
      fails = true;
    },
    delayVerify: (promise) => {
      rows = promise;
    },
    get nativeCalls() {
      return nativeCalls;
    },
    get invalidations() {
      return invalidations;
    },
  };
}

test("signed updates preserve trusted address until approval and persist only the approved sequence", async () => {
  const h = harness();
  assert.equal((await h.stage("invalid")).error, "invalid-signature");
  assert.equal(h.sentinel.record(wallet, "alice").address, A);
  const review = await h.stage();
  assert.equal(review.ok, true);
  assert.equal(h.service.available(wallet, 5), 1);
  assert.equal(h.service.available(wallet, 6), 0);
  assert.equal(h.sentinel.record(wallet, "alice").sequence, 0);
  assert.equal((await h.service.accept(wallet, review.token, 6, async () => assert.fail("wrong owner"))).ok, false);
  assert.ok((await h.allow(review.token)).ok);
  assert.equal(h.invalidations, 1);
  assert.equal((await h.allow(review.token)).error, "stale-review");
  const restarted = createContactSentinel(h.config);
  assert.deepEqual(restarted.record(wallet, "alice"), {
    address: B,
    key,
    fingerprint: digest(key),
    sequence: 1,
    verifiedAt: now,
    verificationMethod: "signed-accepted",
    history: [
      { kind: "verified", at: now, address: A },
      { kind: "signed-accepted", at: now, address: B },
    ],
    shieldedAddress: false,
    transparentAddress: true,
  });
  assert.equal(restarted.record(second, "alice"), undefined);
  assert.equal((await h.stage()).error, "sequence");
  assert.notEqual(await keyId(replacement), digest(key), "the independent fingerprint cannot match a different key");
  assert.equal(await keyId(replacement), digest(replacement));
  assert.equal(await keyId(replacement + "\n"), undefined);
  assert.equal(restarted.enroll(wallet, "alice", replacement, digest(replacement)), true);
  assert.equal(restarted.enroll(wallet, "alice", key, digest(key)), true);
  assert.equal(restarted.record(wallet, "alice").sequence, 1);
});

test("signed update binds scope, addresses, clock, registry freshness, and pinned key", async () => {
  const h = harness();
  for (const [patch, expected] of [
    [{ name: "bob" }, "wrong-contact"],
    [{ network: "main" }, "wrong-contact"],
    [{ keyId: digest(replacement) }, "wrong-key"],
    [{ previous: C }, "address-mismatch"],
    [{ destination: C }, "address-mismatch"],
    [{ issuedAt: now / 1000 + 1 }, "update-time"],
    [{ expiresAt: now / 1000 }, "update-expired"],
    [{ sequence: 0 }, "sequence"],
  ])
    assert.equal((await h.stage(patch)).error, expected, JSON.stringify(patch));
  assert.equal((await h.stage({}, second)).error, "missing-key");
  assert.equal((await h.stage(" ".repeat(MAX_FILE + 1))).error, "oversized");
  const checks = h.nativeCalls;
  for (const reason of ["not-found", "expired", "stale", "incomplete", "network"]) {
    h.set({ ok: false, reason });
    assert.equal((await h.stage()).error, reason);
  }
  assert.equal(h.nativeCalls, checks);
});

test("a signature cannot override capability or shielded policy", async () => {
  const h = harness();
  assert.equal(privacyChange(shielded, pub), true);
  assert.equal(privacyChange(shielded, { ...shielded, transparentReceiver: "p2pkh" }), true);
  assert.equal(privacyChange(pub, shielded), false);
  h.sentinel.setShielded(wallet, "alice", true);
  assert.deepEqual(await h.stage(), { ok: false, error: "shielded-required", signatureVerified: true });
  assert.equal((await h.stage({ destinationCapability: { ...pub, unknown: true } })).error, "unknown-capability");
  assert.equal(
    (await h.stage({ destinationCapability: { ...shielded, expiryHeight: 999 } })).error,
    "unsupported-address",
  );
  assert.equal(h.sentinel.record(wallet, "alice").address, A);
  assert.equal(h.sentinel.record(wallet, "alice").shieldedOnly, true);
});

test("wallet switch, changed snapshot, elapsed approval and write failure fail closed", async () => {
  const h = harness();
  let finish;
  h.delayVerify(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const inFlight = h.stage();
  await Promise.resolve();
  assert.equal((await h.stage()).error, "update-busy");
  h.switch();
  finish();
  assert.equal((await inFlight).error, "stale-review");
  const review = await h.stage();
  assert.ok(review.ok);
  const changeDuringApproval = async () => {
    h.set({ ok: true, address: B, revision: 3, capability: pub });
    return true;
  };
  assert.equal((await h.service.accept(wallet, review.token, 5, changeDuringApproval)).error, "stale-review");
  const expiring = await h.stage();
  h.clock(now + 120_000);
  assert.equal((await h.allow(expiring.token)).error, "stale-review");
  const final = await h.stage();
  h.fail();
  await assert.rejects(h.allow(final.token), /storage/);
  assert.equal(h.sentinel.record(wallet, "alice").address, A);
  assert.equal(h.sentinel.record(wallet, "alice").sequence, 0);
  assert.equal(h.invalidations, 0);
});

test("fresh proposal receives shielded output indices and unchanged snapshots only decode once", async () => {
  const h = harness();
  let refresh;
  let decoded = 0;
  let requests = 0;
  const registry = createRegistry({
    load: async () => {
      requests++;
      return { entries: new Map([["alice", { address: A, expiresAt: Infinity }]]) };
    },
    validateAddress: async () => {
      decoded++;
      return shielded;
    },
    accept: (entries) => h.sentinel.observe(wallet, entries),
    schedule: (tick) => {
      refresh = tick;
    },
  });
  await registry.start();
  await refresh();
  assert.equal(decoded, 1);
  assert.equal(h.nativeCalls, 0);
  assert.equal(requests, 2);
  assert.equal(registry.lookup("alice").capability, shielded);
  const proposals = [];
  let executor = 0;
  const guard = createPaymentGuard({
    registry,
    bindings: { get: h.sentinel.record, set: h.sentinel.save },
    propose: async (_payload, indices) => {
      proposals.push(indices);
      return 10_000;
    },
    clear: async () => {},
    authorize: async () => true,
    confirm: async () => ++executor,
    id: () => "review",
    checkPrivacy: (cap, policy) => destinationStatus(cap, policy, now / 1000),
  });
  const outputs = [
    { address: C, amount: 30_000 },
    { name: "alice", address: A, amount: 30_000 },
  ];
  const beforePolicy = await guard.review(wallet, outputs, 5);
  assert.equal(beforePolicy.ok, true);
  h.sentinel.setShielded(wallet, "alice", true);
  await assert.rejects(
    guard.execute(wallet, beforePolicy.token, outputs, () => true, 5),
    /stale-review/,
  );
  assert.equal(executor, 0);
  const review = await guard.review(wallet, outputs, 5);
  assert.ok(review.ok);
  assert.equal(executor, 0);
  assert.equal(await guard.execute(wallet, review.token, outputs, () => true, 5), 1);
  assert.deepEqual(proposals, [[], [1], [1]]);
  registry.stop();
});
