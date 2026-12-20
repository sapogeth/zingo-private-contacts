"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");
const { canonicalize } = require("@stvor/core");
const {
  createBonsaiVerifier,
  createMemoryReplayStore,
  evaluateTrust,
  verifyAttestation,
} = require("@stvor/zcash-trust");
const { deviceFixture } = require("./device-fixture");
const contact = require("./contact-policy.json");
const samples = 35;
const warmup = 5;

async function measure(fn) {
  const times = [];
  for (let sample = -warmup; sample < samples; sample++) {
    const started = performance.now();
    await fn();
    if (sample >= 0) times.push(performance.now() - started);
  }
  times.sort((a, b) => a - b);
  return { samples, medianMs: times[Math.floor(times.length / 2)], p95Ms: times[Math.ceil(times.length * 0.95) - 1] };
}

async function run() {
  const binary = fs.readFileSync(path.join(__dirname, "contact-verifier.wasm"));
  const raw = fs.readFileSync(path.join(__dirname, "alice.zcontact"), "utf8");
  const bonsai = await createBonsaiVerifier(binary);
  const policy = { kind: "contact-update", ...contact, bonsai };
  const device = await deviceFixture();
  const devicePolicy = {
    kind: "device-access",
    now: device.now,
    expected: device.expected,
    key: device.key,
  };
  const records = await Promise.all(
    Array.from({ length: 100 }, (_, i) => device.sign({ ...device.payload, sequence: i + 1 })),
  );
  const checks = Object.fromEntries(
    [
      "signatureValid",
      "keyTrusted",
      "domainValid",
      "purposeValid",
      "networkValid",
      "contextValid",
      "timeValid",
      "replayValid",
    ].map((key) => [key, true]),
  );
  const direct = await measure(() => assert.equal(bonsai(raw, policy.publicKey).code, 1));
  const packaged = await measure(async () => assert.equal((await verifyAttestation(raw, policy)).decision, "REVIEW"));
  const canonical = await measure(() => canonicalize(device.payload));
  const decision = await measure(() => assert.equal(evaluateTrust("contact-update", checks).decision, "REVIEW"));
  const batch = await measure(async () => {
    const replayStore = createMemoryReplayStore();
    for (const record of records)
      assert.equal((await verifyAttestation(record, { ...devicePolicy, replayStore })).decision, "ALLOW");
  });
  console.log(
    JSON.stringify(
      {
        runtime: process.version,
        hardware: os.cpus()[0].model,
        os: os.type() + " " + os.release(),
        utc: new Date().toISOString(),
        warmup,
        scope:
          "Synthetic public records. WASM already initialized. Device signatures generated before timing. No network, storage, or wallet.",
        sizes: {
          wasmBytes: binary.byteLength,
          contactBytes: Buffer.byteLength(raw),
          bonsaiPublicKeyBytes: contact.publicKey.length / 2,
          bonsaiSignatureBytes: JSON.parse(raw).signature.length / 2,
          deviceEnvelopeBytes: Buffer.byteLength(records[0]),
        },
        metrics: {
          bonsaiDirectWithCopyAndDecode: direct,
          bonsaiWithPackageContext: packaged,
          devicePayloadCanonicalization: canonical,
          contactDecisionOnly: decision,
          deviceBatchOf100: batch,
        },
      },
      null,
      2,
    ),
  );
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
