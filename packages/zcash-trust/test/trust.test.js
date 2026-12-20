"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { canonicalize, generateKeyPair, signCanonical } = require("@stvor/core");
const {
  NOT_EVALUATED,
  createCanonicalAttestation,
  createBonsaiVerifier,
  createMemoryReplayStore,
  verifyAttestation,
} = require("@stvor/zcash-trust");
const { deviceFixture } = require("../examples/device-fixture");

async function setup() {
  const fixture = await deviceFixture();
  return {
    ...fixture,
    policy: {
      kind: "device-access",
      now: fixture.now,
      expected: fixture.expected,
      key: fixture.key,
      replayStore: createMemoryReplayStore(),
    },
  };
}

const demo = path.join(__dirname, "../examples");
const contactRaw = fs.readFileSync(path.join(demo, "alice.zcontact"), "utf8");
const contactPin = require("../examples/contact-policy.json");
async function contactPolicy() {
  return {
    kind: "contact-update",
    ...contactPin,
    bonsai: await createBonsaiVerifier(fs.readFileSync(path.join(demo, "contact-verifier.wasm"))),
  };
}

test("STVOR canonicalization is identical across equivalent property orderings", async () => {
  const { payload } = await setup();
  assert.equal(createCanonicalAttestation(payload), canonicalize(payload));
  assert.equal(
    createCanonicalAttestation(Object.fromEntries(Object.entries(payload).reverse())),
    canonicalize(payload),
  );
});

test("STVOR ES256 authorizes a matching device scope once", async () => {
  const { raw, policy } = await setup();
  const permitted = await verifyAttestation(raw, policy);
  assert.equal(permitted.signatureValid, true);
  assert.equal(permitted.keyTrusted, true);
  assert.equal(permitted.decision, "ALLOW");
  const repeated = await verifyAttestation(raw, policy);
  assert.deepEqual(repeated.reasonCodes, ["replay"]);
  assert.equal(repeated.decision, "BLOCK");
});

test("duplicate concurrent device requests consume at most one grant", async () => {
  const { raw, policy } = await setup();
  const results = await Promise.all(Array.from({ length: 12 }, () => verifyAttestation(raw, policy)));
  assert.equal(results.filter((r) => r.decision === "ALLOW").length, 1);
  assert.equal(results.filter((r) => r.reasonCodes[0] === "replay").length, 11);
});

test("sequence floors reject outdated access after a higher signed sequence", async () => {
  const { raw, payload, sign, policy } = await setup();
  assert.equal((await verifyAttestation(await sign({ ...payload, sequence: 2 }), policy)).decision, "ALLOW");
  assert.deepEqual((await verifyAttestation(raw, policy)).reasonCodes, ["replay"]);
});

test("an unavailable replay store fails closed and reports the unavailable check", async () => {
  const { raw, policy } = await setup();
  for (const replayStore of [
    undefined,
    {
      consume() {
        throw new Error("offline");
      },
    },
    { consume: () => 1 },
  ]) {
    const denied = await verifyAttestation(raw, { ...policy, replayStore });
    assert.equal(denied.replayValid, NOT_EVALUATED);
    assert.equal(denied.decision, "BLOCK");
    assert.deepEqual(denied.reasonCodes, ["replay-store-unavailable"]);
  }
});

test("signed domain, network, audience, resource, subject and action cannot substitute their context", async () => {
  const { policy, raw } = await setup();
  for (const [field, value, reason] of [
    ["domain", "another.example", "wrong-domain"],
    ["network", "main", "wrong-network"],
    ["audience", "another-gateway", "wrong-scope"],
    ["resource", "workspace:other", "wrong-scope"],
    ["subject", "another-device", "wrong-scope"],
    ["issuer", "another-admin", "wrong-scope"],
    ["action", "admin", "wrong-scope"],
    ["purpose", "contact-update", "wrong-purpose"],
  ]) {
    const result = await verifyAttestation(raw, { ...policy, expected: { ...policy.expected, [field]: value } });
    assert.equal(result.signatureValid, true, field);
    assert.equal(result.decision, "BLOCK", field);
    assert.deepEqual(result.reasonCodes, [reason], field);
  }
  assert.equal((await verifyAttestation(raw, policy)).decision, "ALLOW", "scope failures do not consume the sequence");
});

test("altering signed content fails verification even if policy matches the altered field", async () => {
  const { raw, policy } = await setup();
  const envelope = JSON.parse(raw);
  envelope.payload.resource = "workspace:other";
  const result = await verifyAttestation(canonicalize(envelope), {
    ...policy,
    expected: { ...policy.expected, resource: envelope.payload.resource },
  });
  assert.equal(result.contextValid, true);
  assert.equal(result.signatureValid, false);
  assert.equal(result.decision, "BLOCK");
});

test("wrong or undeclared key fails without alternate algorithm selection", async () => {
  const { raw, policy, sign, payload } = await setup();
  const wrong = (await generateKeyPair("ES256")).publicJwk;
  for (const [input, key] of [
    [raw, wrong],
    [await sign({ ...payload, keyId: "a".repeat(43) }), policy.key],
  ]) {
    const result = await verifyAttestation(input, { ...policy, key });
    assert.equal(result.keyTrusted, false);
    assert.equal(result.decision, "BLOCK");
  }
  assert.equal(
    (await verifyAttestation(raw, { ...policy, key: (await generateKeyPair("EdDSA")).publicJwk })).decision,
    "BLOCK",
  );
});

test("a key replacement keeps the sequence floor in the same configured scope", async () => {
  const first = await setup();
  const next = await setup();
  assert.equal((await verifyAttestation(first.raw, first.policy)).decision, "ALLOW");
  assert.equal((await verifyAttestation(next.raw, first.policy)).keyTrusted, false);
  assert.deepEqual((await verifyAttestation(next.raw, { ...first.policy, key: next.key })).reasonCodes, ["replay"]);
});

test("expired and not-yet-valid grants fail even with valid signature", async () => {
  const { raw, policy, payload } = await setup();
  for (const now of [payload.expiresAt, payload.issuedAt - 1]) {
    const result = await verifyAttestation(raw, { ...policy, now });
    assert.equal(result.signatureValid, true);
    assert.equal(result.timeValid, false);
    assert.equal(result.decision, "BLOCK");
  }
});

test("reject malformed, duplicate, oversized and unsupported signed envelopes", async () => {
  const { raw, policy, payload, sign } = await setup();
  const duplicate = raw.replace('"version":1', '"version":1,"version":1');
  assert.notEqual(duplicate, raw);
  const { subject, ...withoutSubject } = payload;
  for (const [input, reason] of [
    ["{", "malformed-envelope"],
    [duplicate, "noncanonical-envelope"],
    [" " + raw, "noncanonical-envelope"],
    [" ".repeat(4097), "input-size"],
    [await sign({ ...payload, version: 2 }), "unsupported-device-record"],
    [await sign({ ...payload, algorithm: "other" }), "unsupported-device-record"],
    [await sign(withoutSubject), "unsupported-device-record"],
  ]) {
    const result = await verifyAttestation(input, policy);
    assert.equal(result.decision, "BLOCK");
    assert.deepEqual(result.reasonCodes, [reason]);
  }
});

test("existing Bonsai vector evaluates to REVIEW with wallet policy unevaluated", async () => {
  const result = await verifyAttestation(contactRaw, await contactPolicy());
  assert.equal(result.decision, "REVIEW");
  assert.equal(result.signatureValid, true);
  assert.equal(result.keyTrusted, true);
  assert.equal(result.policyCompatible, NOT_EVALUATED);
});

test("Bonsai separates a valid signature from matching network, destination and replay context", async () => {
  const policy = await contactPolicy();
  for (const [changed, reason] of [
    [{ network: "main" }, "wrong-network"],
    [{ destination: "other" }, "contact-context"],
    [{ name: "bob" }, "contact-context"],
    [{ sequenceFloor: 1 }, "sequence-floor"],
    [{ now: 1797811200 }, "time-window"],
  ]) {
    const result = await verifyAttestation(contactRaw, { ...policy, ...changed });
    assert.equal(result.signatureValid, true);
    assert.equal(result.decision, "BLOCK");
    assert.deepEqual(result.reasonCodes, [reason]);
  }
  const tampered = contactRaw.replace('"sequence": 1', '"sequence": 2');
  assert.notEqual(tampered, contactRaw);
  assert.equal((await verifyAttestation(tampered, policy)).signatureValid, false);
});

test("device and contact files cannot be accepted by the other consumer", async () => {
  const { raw, policy } = await setup();
  assert.equal((await verifyAttestation(contactRaw, policy)).decision, "BLOCK");
  assert.equal((await verifyAttestation(raw, await contactPolicy())).decision, "BLOCK");
});

test("a valid grant from a revoked key cannot consume the sequence", async () => {
  const { raw, policy, payload } = await setup();
  const revoked = await verifyAttestation(raw, { ...policy, revokedKeyIds: [payload.keyId] });
  assert.equal(revoked.signatureValid, true);
  assert.equal(revoked.keyTrusted, false);
  assert.deepEqual(revoked.reasonCodes, ["revoked-key"]);
  assert.equal((await verifyAttestation(raw, policy)).decision, "ALLOW");
});

test("SQLite replay floor persists across connections and reopen", async () => {
  const { createSqliteReplayStore } = require("@stvor/zcash-trust/sqlite-replay");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "zcash-trust-replay-"));
  const file = path.join(dir, "replay.sqlite");
  const stores = [];
  try {
    const open = () => {
      const store = createSqliteReplayStore(file);
      stores.push(store);
      return store;
    };
    const first = open(),
      second = open();
    const { raw, policy, payload, sign } = await setup();
    const outcomes = await Promise.all(
      [first, second].map((replayStore) => verifyAttestation(raw, { ...policy, replayStore })),
    );
    assert.deepEqual(outcomes.map((r) => r.decision).sort(), ["ALLOW", "BLOCK"]);
    stores.pop().close();
    stores.pop().close();
    const reopened = open();
    assert.deepEqual((await verifyAttestation(raw, { ...policy, replayStore: reopened })).reasonCodes, ["replay"]);
    assert.equal(
      (await verifyAttestation(await sign({ ...payload, sequence: 2 }), { ...policy, replayStore: reopened })).decision,
      "ALLOW",
    );
  } finally {
    for (const store of stores) store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Bonsai device grants bind the signed scope and trusted algorithm", async () => {
  const { createBonsaiDeviceVerifier } = require("@stvor/zcash-trust");
  const fixture = require("../examples/device-bonsai.json");
  const bonsaiDevice = await createBonsaiDeviceVerifier(fs.readFileSync(path.join(demo, "device-verifier.wasm")));
  const policy = {
    kind: "device-access",
    algorithm: "bonsai",
    key: fixture.key,
    now: fixture.now,
    expected: fixture.expected,
    bonsaiDevice,
    replayStore: createMemoryReplayStore(),
  };
  const raw = fixture.raw;
  const envelope = JSON.parse(raw);
  for (const patch of [
    { now: fixture.now + 120 },
    { key: "00".repeat(40) },
    { revokedKeyIds: [envelope.payload.keyId] },
    ...["resource", "audience", "domain", "network", "purpose"].map((field) => ({
      expected: { ...fixture.expected, [field]: field === "network" ? "main" : "different" },
    })),
  ])
    assert.equal((await verifyAttestation(raw, { ...policy, ...patch })).decision, "BLOCK");
  const changed = canonicalize({ ...envelope, payload: { ...envelope.payload, sequence: 2 } });
  assert.equal((await verifyAttestation(changed, policy)).signatureValid, false);
  assert.equal((await verifyAttestation(contactRaw, policy)).decision, "BLOCK");
  assert.equal((await verifyAttestation(raw, await contactPolicy())).decision, "BLOCK");
  assert.equal((await verifyAttestation(raw, (await setup()).policy)).decision, "BLOCK");
  assert.equal((await verifyAttestation(raw, policy)).decision, "ALLOW");
  assert.deepEqual((await verifyAttestation(raw, policy)).reasonCodes, ["replay"]);
});
