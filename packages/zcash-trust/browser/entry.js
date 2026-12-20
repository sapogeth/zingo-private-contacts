"use strict";
const { canonicalize } = require("@stvor/core");
const {
  createBonsaiVerifier,
  createBonsaiDeviceVerifier,
  createMemoryReplayStore,
  verifyAttestation,
} = require("../index");
const contact = require("../examples/contact-policy.json");
const device = require("../examples/device-bonsai.json");
const deviceBinary = require("../examples/device-verifier.wasm");

const deck = document.getElementById("trust-scenarios");
const result = document.getElementById("trust-decision");
const rows = document.getElementById("trust-checks");
let store = createMemoryReplayStore();
let bonsai;
let bonsaiDevice;
let busy = false;

const messages = {
  "wrong-domain": "The signed application differs from the configured application.",
  "wrong-network": "The signed network differs from the configured network.",
  "wrong-key": "The signature key differs from the configured key.",
  "wrong-scope": "The signed resource, audience or action differs from the request.",
  "invalid-signature": "The signed message or signature changed.",
  "time-window": "The sample is outside its signed time window.",
  replay: "This sequence has already been consumed in this tab.",
};
const labels = [
  ["signatureValid", "Signature"],
  ["keyTrusted", "Configured demo key"],
  ["domainValid", "Application"],
  ["purposeValid", "Purpose"],
  ["networkValid", "Network"],
  ["contextValid", "Recipient or resource context"],
  ["timeValid", "Time window"],
  ["replayValid", "Sequence"],
  ["policyCompatible", "Application policy"],
];

function display(report) {
  result.textContent =
    report.decision === "ALLOW"
      ? "ALLOW — the sample grants read access to the demo resource."
      : report.decision === "REVIEW"
        ? "REVIEW — the signed change matches this sample. A wallet must still review the update."
        : "BLOCK — " + (messages[report.reasonCodes[0]] ?? "The attestation did not meet the requirements.");
  for (const [field, title] of labels) {
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    const row = document.createElement("div");
    dt.textContent = title;
    const check = report[field];
    dd.textContent = check === true ? "Passed" : check === false ? "Failed" : "Not evaluated";
    row.append(dt, dd);
    rows.append(row);
  }
}

deck.addEventListener("click", async (event) => {
  const sample = event.target.closest("button")?.dataset.sample;
  if (!sample || busy) return;
  rows.replaceChildren();
  if (sample === "reset") {
    store = createMemoryReplayStore();
    result.textContent = "Demo sequence state reset.";
    return;
  }
  busy = true;
  const button = event.target.closest("button");
  button.setAttribute("aria-disabled", "true");
  result.textContent = "Checking locally…";
  try {
    if (sample === "contact-valid" || sample === "contact-expired") {
      bonsai ??= createBonsaiVerifier(Uint8Array.from(atob(window.contactBundle.wasm), (c) => c.charCodeAt(0)));
      const file = sample === "contact-expired" ? window.contactBundle.expired : window.contactBundle.valid;
      display(await verifyAttestation(file, { kind: "contact-update", ...contact, bonsai: await bonsai }));
    } else {
      const expected = { ...device.expected };
      bonsaiDevice ??= createBonsaiDeviceVerifier(
        Uint8Array.from(atob(deviceBinary.split(",")[1]), (c) => c.charCodeAt(0)),
      );
      let raw = sample === "contact-as-device" ? window.contactBundle.valid : device.raw;
      if (sample === "wrong-domain") expected.domain = "other.example";
      if (sample === "wrong-resource") expected.resource = "workspace:other";
      if (sample === "changed-device") {
        const envelope = JSON.parse(raw);
        envelope.payload.sequence++;
        raw = canonicalize(envelope);
      }
      display(
        await verifyAttestation(raw, {
          kind: "device-access",
          algorithm: "bonsai",
          bonsaiDevice: await bonsaiDevice,
          replayStore: store,
          expected,
          key: sample === "wrong-key" ? "00".repeat(40) : device.key,
          now: sample === "expired-device" ? device.now + 120 : device.now,
        }),
      );
    }
  } catch {
    result.textContent = "BLOCK — the local verifier is unavailable.";
  } finally {
    busy = false;
    button.removeAttribute("aria-disabled");
  }
});
