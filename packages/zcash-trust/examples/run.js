"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createBonsaiVerifier, createMemoryReplayStore, verifyAttestation } = require("@stvor/zcash-trust");
const { deviceFixture } = require("./device-fixture");

async function run() {
  const read = (name) => fs.readFileSync(path.join(__dirname, name));
  const bonsai = await createBonsaiVerifier(read("contact-verifier.wasm"));
  const raw = read("alice.zcontact").toString("utf8");
  const contact = { kind: "contact-update", bonsai, ...JSON.parse(read("contact-policy.json")) };
  const migrated = await verifyAttestation(raw, contact);
  assert.equal(migrated.decision, "REVIEW");
  assert.equal(migrated.policyCompatible, "NOT_EVALUATED");

  const device = await deviceFixture();
  const access = {
    kind: "device-access",
    now: device.now,
    expected: device.expected,
    key: device.key,
    replayStore: createMemoryReplayStore(),
  };
  const allowed = await verifyAttestation(device.raw, access);
  const repeated = await verifyAttestation(device.raw, access);
  const wrongResource = await verifyAttestation(device.raw, {
    ...access,
    expected: { ...access.expected, resource: "workspace:other" },
  });
  const wrongConsumer = await verifyAttestation(raw, access);
  assert.equal(allowed.decision, "ALLOW");
  for (const result of [repeated, wrongResource, wrongConsumer]) assert.equal(result.decision, "BLOCK");
  console.log(JSON.stringify({ migrated, allowed, repeated, wrongResource, wrongConsumer }, null, 2));
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
