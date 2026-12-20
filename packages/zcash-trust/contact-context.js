"use strict";

// The record has already passed the application's trusted signature verifier.
function checkContactContext(record, expected) {
  const networkValid = record.network === expected.network;
  const nameMatches = record.name === expected.name;
  const keyTrusted = record.keyId === expected.keyId;
  const addressMatches =
    record.previous === expected.previous &&
    record.destination === expected.destination &&
    expected.previous !== expected.destination;
  const replayValid =
    Number.isSafeInteger(expected.sequenceFloor) &&
    expected.sequenceFloor >= 0 &&
    Number.isSafeInteger(record.sequence) &&
    record.sequence > expected.sequenceFloor;
  const expired = record.expiresAt <= expected.now;
  const timeValid =
    Number.isSafeInteger(record.issuedAt) &&
    Number.isSafeInteger(record.expiresAt) &&
    record.issuedAt <= expected.now &&
    !expired;
  let error;
  if (!networkValid || !nameMatches) error = "wrong-contact";
  else if (!keyTrusted) error = "wrong-key";
  else if (!replayValid) error = "sequence";
  else if (!addressMatches) error = "address-mismatch";
  else if (!timeValid) error = expired ? "update-expired" : "update-time";
  return { networkValid, keyTrusted, contextValid: nameMatches && addressMatches, timeValid, replayValid, error };
}

module.exports = { checkContactContext };
