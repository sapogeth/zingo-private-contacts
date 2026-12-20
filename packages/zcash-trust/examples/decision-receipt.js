"use strict";
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { canonicalize, generateKeyPair, jwkThumbprint, signCanonical, verifyCanonical } = require("@stvor/core");
const { createMemoryReplayStore, verifyAttestation } = require("@stvor/zcash-trust");
const { deviceFixture } = require("./device-fixture");

const kind = "zcash.example.local-decision-receipt/v1";
const fields = ["type", "policy", "decision", "observedAt", "keyId"];
async function verifyDocument({ receipt, pinnedKey }) {
  const { payload, signature } = receipt;
  if (
    Object.keys(payload).length !== fields.length ||
    !fields.every((name) => Object.hasOwn(payload, name)) ||
    payload.type !== kind ||
    payload.policy !== "fixture-workspace-read" ||
    !["ALLOW", "REVIEW", "BLOCK"].includes(payload.decision) ||
    !Number.isSafeInteger(payload.observedAt) ||
    typeof signature !== "string" ||
    !/^[A-Za-z0-9_-]{86}$/.test(signature) ||
    pinnedKey.kty !== "EC" ||
    pinnedKey.crv !== "P-256" ||
    Object.hasOwn(pinnedKey, "d") ||
    payload.keyId !== (await jwkThumbprint(pinnedKey))
  )
    return false;
  return verifyCanonical(payload, signature, pinnedKey);
}
async function run() {
  if (process.argv.includes("--verify")) {
    try {
      const raw = require("node:fs").readFileSync(0, "utf8");
      const value = JSON.parse(raw);
      if (canonicalize(value) !== raw || !(await verifyDocument(value))) process.exitCode = 1;
    } catch {
      process.exitCode = 1;
    }
    return;
  }
  const fixture = await deviceFixture();
  const { decision } = await verifyAttestation(fixture.raw, {
    kind: "device-access",
    key: fixture.key,
    expected: fixture.expected,
    now: fixture.now,
    replayStore: createMemoryReplayStore(),
  });
  assert.equal(decision, "ALLOW");
  const { publicJwk: pinnedKey, privateJwk } = await generateKeyPair("ES256");
  assert.notEqual(await jwkThumbprint(pinnedKey), fixture.payload.keyId);
  const payload = {
    type: kind,
    policy: "fixture-workspace-read",
    decision,
    observedAt: Math.floor(Date.now() / 1000),
    keyId: await jwkThumbprint(pinnedKey),
  };
  const receipt = { payload, signature: await signCanonical(payload, privateJwk) };
  const offlineStatus = (document) =>
    spawnSync(process.execPath, [__filename, "--verify"], {
      input: canonicalize({ receipt: document, pinnedKey }),
      timeout: 5000,
    }).status;
  assert.equal(offlineStatus(receipt), 0);
  assert.equal(offlineStatus({ ...receipt, payload: { ...payload, decision: "BLOCK" } }), 1);
  console.log(
    JSON.stringify({
      synthetic: true,
      receipt,
      pinnedDemoIssuer: pinnedKey,
      independentProcessVerified: true,
      alteredDecisionRejected: true,
    }),
  );
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
