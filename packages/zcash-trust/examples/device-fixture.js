"use strict";
const { generateKeyPair, jwkThumbprint, signCanonical, canonicalize } = require("@stvor/core");

const now = 1797768000;
const expected = Object.freeze({
  domain: "stvor.example.access",
  purpose: "device-access",
  network: "test",
  issuer: "fixture-admin",
  subject: "fixture-device",
  audience: "fixture-gateway",
  resource: "workspace:demo",
  action: "read",
});
async function deviceFixture() {
  const { publicJwk: key, privateJwk } = await generateKeyPair("ES256");
  const payload = {
    ...expected,
    version: 1,
    algorithm: "ES256",
    keyId: await jwkThumbprint(key),
    issuedAt: now - 60,
    expiresAt: now + 60,
    sequence: 1,
  };
  const sign = async (value) => canonicalize({ payload: value, signature: await signCanonical(value, privateJwk) });
  return { raw: await sign(payload), payload, sign, key, now, expected };
}
module.exports = { deviceFixture };
