"use strict";

const { canonicalize, verifyCanonical, jwkThumbprint } = require("@stvor/core");
const { checkContactContext } = require("./contact-context");

const NOT_EVALUATED = "NOT_EVALUATED";
const CONTACT = "contact-update";
const DEVICE = "device-access";
const DEVICE_FIELDS = [
  "version",
  "algorithm",
  "domain",
  "purpose",
  "network",
  "issuer",
  "subject",
  "audience",
  "resource",
  "action",
  "keyId",
  "sequence",
  "issuedAt",
  "expiresAt",
];
const SCOPE_FIELDS = ["domain", "purpose", "network", "issuer", "subject", "audience", "resource", "action"];
const CHECKS = [
  "signatureValid",
  "keyTrusted",
  "domainValid",
  "purposeValid",
  "networkValid",
  "contextValid",
  "timeValid",
  "replayValid",
  "policyCompatible",
];
const label = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,127}$/;
const hex80 = /^[0-9a-f]{80}$/;
const hex64 = /^[0-9a-f]{64}$/;
const b64Key = /^[A-Za-z0-9_-]{43}$/;
const bonsaiSignature = /^[0-9a-f]{15624}$/;
const b64Signature = /^[A-Za-z0-9_-]{86}$/;
const encoder = new TextEncoder();

function hasFields(object, fields) {
  return (
    object &&
    typeof object === "object" &&
    !Array.isArray(object) &&
    Object.keys(object).length === fields.length &&
    fields.every((name) => Object.hasOwn(object, name))
  );
}

function validDevice(payload) {
  return (
    hasFields(payload, DEVICE_FIELDS) &&
    payload.version === 1 &&
    ["ES256", "bonsai"].includes(payload.algorithm) &&
    payload.purpose === DEVICE &&
    ["test", "main"].includes(payload.network) &&
    SCOPE_FIELDS.every((name) => typeof payload[name] === "string" && label.test(payload[name])) &&
    typeof payload.keyId === "string" &&
    (payload.algorithm === "bonsai" ? hex64 : b64Key).test(payload.keyId) &&
    Number.isSafeInteger(payload.sequence) &&
    payload.sequence > 0 &&
    Number.isSafeInteger(payload.issuedAt) &&
    payload.issuedAt >= 0 &&
    Number.isSafeInteger(payload.expiresAt) &&
    payload.expiresAt > payload.issuedAt
  );
}

function createCanonicalAttestation(payload) {
  if (!validDevice(payload)) throw new TypeError("Invalid v1 device access attestation");
  return canonicalize(payload);
}

function evaluateTrust(kind, supplied, reasonCodes = []) {
  const checks = Object.fromEntries(
    CHECKS.map((name) => [name, supplied[name] === true ? true : supplied[name] === false ? false : NOT_EVALUATED]),
  );
  const valid = CHECKS.every(
    (name) =>
      checks[name] === true || (kind === CONTACT && name === "policyCompatible" && checks[name] === NOT_EVALUATED),
  );
  return {
    ...checks,
    decision:
      reasonCodes.length || !valid ? "BLOCK" : kind === CONTACT ? "REVIEW" : kind === DEVICE ? "ALLOW" : "BLOCK",
    reasonCodes: [...reasonCodes],
  };
}

function createMemoryReplayStore() {
  const floors = new Map();
  return Object.freeze({
    // Synchronous compare and write within one process. Replace with a transactional store for production.
    consume(scope, sequence) {
      if (!Number.isSafeInteger(sequence) || sequence <= (floors.get(scope) ?? 0)) return false;
      floors.set(scope, sequence);
      return true;
    },
  });
}

async function createBonsaiVerifier(binary) {
  const { instance } = await WebAssembly.instantiate(binary);
  const { memory, input, verify } = instance.exports;
  return (text, publicKey) => {
    if (typeof text !== "string" || !hex80.test(publicKey)) return { code: 0 };
    const bytes = encoder.encode(text);
    if (!bytes.length || bytes.length > 18_000) return { code: 0 };
    const buffer = new Uint8Array(memory.buffer, input(), 18_080);
    buffer.set(encoder.encode(publicKey));
    buffer.set(bytes, 80);
    const code = verify(bytes.length);
    return code === 1 ? { code, record: JSON.parse(text) } : { code };
  };
}

async function createBonsaiDeviceVerifier(binary) {
  const { instance } = await WebAssembly.instantiate(binary);
  const { input, memory, verify } = instance.exports;
  return (payload, signature, key) => {
    if (
      typeof payload !== "string" ||
      typeof signature !== "string" ||
      typeof key !== "string" ||
      !bonsaiSignature.test(signature) ||
      !hex80.test(key)
    )
      return false;
    const bytes = encoder.encode(payload);
    if (!bytes.length || bytes.length > 4096) return false;
    const buffer = new Uint8Array(memory.buffer, input(), 40 + 7812 + bytes.length);
    for (let i = 0; i < 40; i++) buffer[i] = parseInt(key.slice(i * 2, i * 2 + 2), 16);
    for (let i = 0; i < 7812; i++) buffer[i + 40] = parseInt(signature.slice(i * 2, i * 2 + 2), 16);
    buffer.set(bytes, 40 + 7812);
    return verify(bytes.length) === 1;
  };
}

async function bonsaiKeyId(key) {
  const bytes = Uint8Array.from(key.match(/../g), (byte) => parseInt(byte, 16));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function verifyAttestation(raw, policy) {
  const kind = policy?.kind;
  const checks = {};
  const finish = (...reasons) => evaluateTrust(kind, checks, reasons);
  if (![CONTACT, DEVICE].includes(kind)) return finish("unsupported-consumer");
  const algorithm = kind === DEVICE ? (policy.algorithm ?? "ES256") : "bonsai";
  if (!["ES256", "bonsai"].includes(algorithm)) return finish("unsupported-algorithm");
  const pq = algorithm === "bonsai";
  const limit = kind === CONTACT ? 18_000 : pq ? 20_000 : 4_096;
  if (typeof raw !== "string" || !raw.length || raw.length > limit || encoder.encode(raw).length > limit)
    return finish("input-size");
  const now = policy.now;
  if (!Number.isSafeInteger(now) || now < 0) return finish("clock-unavailable");

  if (kind === CONTACT) {
    const { publicKey, keyId, network, name, previous, destination, sequenceFloor, bonsai } = policy;
    if (
      typeof publicKey !== "string" ||
      !hex80.test(publicKey) ||
      typeof keyId !== "string" ||
      !hex64.test(keyId) ||
      typeof bonsai !== "function"
    )
      return finish("pinned-key-unavailable");
    let result;
    try {
      result = await bonsai(raw, publicKey);
    } catch {
      return finish("verifier-unavailable");
    }
    if (result.code !== 1) {
      if (result.code === 2) checks.keyTrusted = false;
      if (result.code === 2 || result.code === 3) checks.signatureValid = false;
      return finish(
        result.code === 2 ? "wrong-key" : result.code === 3 ? "invalid-signature" : "unsupported-contact-record",
      );
    }
    const record = result.record;
    if (
      !record ||
      record.version !== 1 ||
      record.recordType !== "address-update" ||
      record.algorithm !== "bonsai" ||
      record.revision !== "0.4.0"
    )
      return finish("unsupported-contact-record");
    checks.signatureValid = true;
    checks.domainValid = true; // The existing wire verifier authenticates its fixed domain.
    checks.purposeValid = true;
    const { error: _walletError, ...contactChecks } = checkContactContext(record, {
      network,
      name,
      keyId,
      previous,
      destination,
      sequenceFloor,
      now,
    });
    Object.assign(checks, contactChecks);
    const reasons = [];
    if (!checks.keyTrusted) reasons.push("wrong-key");
    if (!checks.networkValid) reasons.push("wrong-network");
    if (!checks.contextValid) reasons.push("contact-context");
    if (!checks.timeValid) reasons.push("time-window");
    if (!checks.replayValid) reasons.push("sequence-floor");
    return finish(...reasons);
  }

  let envelope;
  try {
    envelope = JSON.parse(raw);
  } catch {
    return finish("malformed-envelope");
  }
  if (
    !hasFields(envelope, ["payload", "signature"]) ||
    !validDevice(envelope.payload) ||
    typeof envelope.signature !== "string" ||
    !(pq ? bonsaiSignature : b64Signature).test(envelope.signature)
  )
    return finish("unsupported-device-record");
  // Require the complete RFC 8785 envelope to match, rejecting duplicate keys and re-encodings.
  if (canonicalize(envelope) !== raw) return finish("noncanonical-envelope");

  const { payload, signature } = envelope;
  if (payload.algorithm !== algorithm) return finish("unsupported-device-record");
  const { key, expected, replayStore } = policy;
  const revoked = policy.revokedKeyIds;
  if (
    revoked !== undefined &&
    (!Array.isArray(revoked) || revoked.some((id) => typeof id !== "string" || !(pq ? hex64 : b64Key).test(id)))
  )
    return finish("revocation-policy-unavailable");
  const revokedKey = revoked?.includes(payload.keyId) === true;
  if (pq && (typeof key !== "string" || !hex80.test(key) || typeof policy.bonsaiDevice !== "function"))
    return finish("pinned-key-unavailable");
  if (
    !pq &&
    (!key ||
      key.kty !== "EC" ||
      key.crv !== "P-256" ||
      Object.hasOwn(key, "d") ||
      typeof key.x !== "string" ||
      !b64Key.test(key.x) ||
      typeof key.y !== "string" ||
      !b64Key.test(key.y))
  )
    return finish("pinned-key-unavailable");
  const pinnedKey = pq ? key : { kty: key.kty, crv: key.crv, x: key.x, y: key.y };
  checks.domainValid = payload.domain === expected?.domain;
  checks.purposeValid = payload.purpose === expected?.purpose;
  checks.networkValid = payload.network === expected?.network;
  checks.contextValid = SCOPE_FIELDS.slice(3).every((name) => payload[name] === expected?.[name]);
  checks.timeValid = payload.issuedAt <= now && now < payload.expiresAt;
  checks.policyCompatible = checks.contextValid; // The requested action is part of the locally configured scope.
  try {
    checks.keyTrusted =
      !revokedKey && payload.keyId === (await (pq ? bonsaiKeyId(pinnedKey) : jwkThumbprint(pinnedKey)));
    checks.signatureValid =
      (await (pq
        ? policy.bonsaiDevice(canonicalize(payload), signature, pinnedKey)
        : verifyCanonical(payload, signature, pinnedKey))) === true;
  } catch {
    return finish("verifier-unavailable");
  }
  const reasons = [];
  if (!checks.keyTrusted) reasons.push(revokedKey ? "revoked-key" : "wrong-key");
  if (!checks.signatureValid) reasons.push("invalid-signature");
  if (!checks.domainValid) reasons.push("wrong-domain");
  if (!checks.purposeValid) reasons.push("wrong-purpose");
  if (!checks.networkValid) reasons.push("wrong-network");
  if (!checks.contextValid) reasons.push("wrong-scope");
  if (!checks.timeValid) reasons.push("time-window");
  if (reasons.length) return finish(...reasons);
  if (typeof replayStore?.consume !== "function") return finish("replay-store-unavailable");
  try {
    // A key replacement does not reset the floor for this scope.
    const scope = canonicalize(SCOPE_FIELDS.map((name) => payload[name]));
    const consumed = await replayStore.consume(scope, payload.sequence);
    if (typeof consumed !== "boolean") return finish("replay-store-unavailable");
    checks.replayValid = consumed;
  } catch {
    return finish("replay-store-unavailable");
  }
  return checks.replayValid ? finish() : finish("replay");
}

module.exports = {
  NOT_EVALUATED,
  createCanonicalAttestation,
  createBonsaiVerifier,
  createBonsaiDeviceVerifier,
  createMemoryReplayStore,
  evaluateTrust,
  verifyAttestation,
};
