"use strict";

const saved = "tm9ofD7kHR7AF8MsJomEzLqGcrLCBkD9gDj";
const changed = "tm9ty64b2UE2PWqVH1NN7hBmZr27U771NKY";
const supported =
  "utest1gslv0u0pgvt66e9f5e59hs9faag6qaflz0hq2sprjzfdmfzccljyrkzwvs0v3wrpmud94y4pem42dta4s4nlpvc4qn6xmnw8hy3vv7q2";
const address = (label, value) => [label, value, "address"];
const scenarios = {
  journey: [
    {
      title: "You verified Alice’s address",
      detail: "You checked the full address with Alice over a channel you already trust.",
      rows: [address("Verified address", saved), ["Saved contact", "alice.zec", "good"]],
      action: "Check the next snapshot",
    },
    {
      title: "Same name. New destination.",
      detail: "A new shared registry snapshot gives Alice a different address.",
      rows: [address("Previously verified", saved), address("Registry destination", supported)],
      action: "Try the old payment review",
    },
    {
      title: "The old payment review is blocked",
      detail:
        "Alice’s saved verification still points to the previous address. Check the new destination separately or inspect Alice’s signed update.",
      rows: [
        ["Prior review", "Invalidated", "warning"],
        ["Payment", "Paused", "warning"],
      ],
      action: "Inspect Alice’s signed update",
    },
    {
      title: "Alice sent a signed migration",
      detail: "You already pinned the fingerprint of Alice’s dedicated contact key.",
      rows: [address("Signed destination", supported), ["Key", "Previously confirmed independently"]],
      action: "Check the signature",
    },
    {
      title: "The update matches the trusted key",
      detail: "The signature authenticates Alice’s proposed address. You still choose whether to accept it.",
      rows: [
        address("Previously verified", saved),
        address("Signed destination", supported),
        ["Signature", "Verified", "good"],
        ["Address", "Awaiting acceptance", "warning"],
      ],
      action: "Accept the reviewed address",
    },
    {
      title: "The new address is saved",
      detail: "Your payment approval stays separate from the contact update. Open a new payment review.",
      rows: [address("New verified address", supported), ["Old review", "Retired", "warning"]],
      action: "Open a fresh payment review",
    },
    {
      title: "Fresh payment review",
      detail: "The wallet can now compare this newly verified address, the amount and the selected output pool.",
      rows: [address("Reviewed destination", supported), ["Amount", "0.0025 TAZ"], ["Approval", "Still required"]],
      action: "See the recorded Testnet payment",
    },
    {
      title: "A confirmed Testnet payment",
      detail: "This is separate recorded evidence from two isolated wallets. The steps above use a simulated contact.",
      rows: [
        ["Recipient", "zpccontinuityba1b66.zec"],
        ["Observed", "Three confirmations · block 4,765,346", "good"],
      ],
      action: "Walkthrough complete",
      evidence: true,
    },
  ],
  verified: [
    {
      title: "Address matches your saved verification",
      detail: "Alice’s current destination is the one you checked through a trusted channel.",
      rows: [
        address("Current destination", saved),
        ["Privacy preference", "Allow transparent outputs"],
        ["Verification", "Independently verified", "good"],
      ],
      action: "Open payment review",
    },
    {
      title: "Payment review ready",
      detail: "You can compare the reviewed destination, amount and output pool before confirming in the wallet.",
      rows: [
        address("Reviewed destination", saved),
        ["Amount", "0.0025 TAZ"],
        ["Illustrative fee", "0.0001 TAZ"],
        ["Output pool in this simulation", "Transparent"],
      ],
      action: "Review complete",
    },
  ],
  changed: [
    {
      title: "Payment paused: Alice’s address changed",
      detail:
        "The shared snapshot now gives a different destination. Ask Alice for the full address through a separate trusted channel.",
      rows: [
        address("Previously verified", saved),
        address("New registry destination", changed),
        ["Verification", "Independent check required", "warning"],
      ],
      action: "Simulate independent confirmation",
    },
    {
      title: "New destination verified independently",
      detail:
        "The operator compared the full address with Alice’s independently supplied reference. The prior review is retired.",
      rows: [address("New verified address", changed), ["Next step", "Open a fresh payment review"]],
      action: "Address review complete",
    },
  ],
  signed: [
    {
      title: "Alice has a previously confirmed key",
      detail:
        "The sender enrolled Alice’s dedicated public key after comparing its fingerprint through a separate channel.",
      rows: [
        address("Previously verified", saved),
        address("Proposed destination", supported),
        ["Contact key", "Fingerprint independently confirmed"],
      ],
      action: "Review the signed file",
    },
    {
      title: "Signature verified",
      detail:
        "The recorded native verifier matched the signed update to the pinned key. The previously trusted address stays in place until the operator accepts.",
      rows: [
        address("Current trusted address", saved),
        address("Proposed destination", supported),
        ["Change authorization", "Acceptance required", "warning"],
      ],
      action: "Accept this address change",
    },
    {
      title: "Fresh payment review required",
      detail: "The operator accepted the new address. A payment review created before acceptance has expired.",
      rows: [address("New verified destination", supported), ["Prior payment review", "Retired", "warning"]],
      action: "Open fresh review",
    },
    {
      title: "Review the accepted destination",
      detail: "You can now review the newly verified address and choose whether to authorize a payment in the wallet.",
      rows: [address("Reviewed destination", supported), ["Payment", "No transaction sent"]],
      action: "Review complete",
    },
  ],
  blocked: [
    {
      title: "The recipient proposes a transparent destination",
      detail:
        "Alice’s previous address can receive a shielded output. The new destination would expose the payment amount and destination publicly.",
      rows: [
        address("Shielded destination", supported),
        address("Proposed transparent destination", changed),
        ["Privacy preference", "Shielded only"],
      ],
      action: "Review signature and policy",
    },
    {
      title: "Signature verified. Payment paused.",
      detail:
        "The recipient authenticated the update. Your wallet still enforces Shielded only. Keep the policy and ask Alice for a suitable destination.",
      rows: [
        ["Signature", "Verified", "good"],
        ["Payment", "Paused by your privacy preference", "warning"],
        ["Current trust", "Existing address retained"],
      ],
      action: "Keep Shielded only",
    },
    {
      title: "Shielded-only preference kept",
      detail:
        "You can independently change your preference in the wallet. This review leaves the verified destination and the preference in place.",
      rows: [
        ["Privacy preference", "Shielded only"],
        ["Payment", "No transaction sent"],
      ],
      action: "Review complete",
    },
  ],
  restored: [
    {
      title: "An interruption was observed",
      detail: "The wallet recorded a different address in an accepted snapshot.",
      rows: [
        address("Verified A", saved),
        address("Observed B", changed),
        ["Contact status", "Payment paused", "warning"],
      ],
      action: "Observe the return to A",
    },
    {
      title: "The old address returned. Check again.",
      detail:
        "The earlier interruption is still present after a restart. Changes occurring entirely between accepted snapshots are outside the observation window.",
      rows: [
        address("Current registry address A", saved),
        ["Observed sequence", "A → B → A"],
        ["Contact status", "Independent confirmation required", "warning"],
      ],
      action: "Review complete",
    },
  ],
  offline: [
    {
      title: "Registry connection unavailable",
      detail:
        "Nym connectivity is unavailable. The wallet pauses private name resolution and any named payment review.",
      rows: [
        ["Transport", "Nym unavailable", "warning"],
        ["Direct connection", "Fallback disabled"],
        ["Recovery", "Restore Nym and refresh"],
      ],
      action: "Restore connection in the simulation",
    },
    {
      title: "Fresh snapshot ready",
      detail:
        "A complete new snapshot is accepted. Compare the current contact state before starting another payment review.",
      rows: [
        ["Transport", "Nym"],
        ["Next step", "Start a fresh review"],
      ],
      action: "Review complete",
    },
  ],
  networks: [
    {
      title: "Testnet contact workspace",
      detail: "The active Testnet wallet reads the Testnet registry and keeps its own trust records.",
      rows: [
        ["Registry", "Testnet via Nym"],
        ["Named review", "Available"],
        ["Named sending", "User approval required"],
      ],
      action: "Switch to opt-in Mainnet",
    },
    {
      network: "Mainnet · ZEC",
      title: "Mainnet opens a separate trust workspace",
      detail:
        "The same name on Mainnet must be checked independently in this network. Old Testnet reviews are retired.",
      rows: [
        ["Registry", "Mainnet via Nym"],
        ["Named proposals", "Preview only"],
        ["Named sending", "Disabled", "warning"],
      ],
      action: "Review complete",
    },
  ],
};
const queue = {
  signed: {
    contact: "Contractor 098",
    title: "An eligible signed move",
    detail: "The file matches the independently pinned key. Open the update to review and approve the new destination.",
    scenario: "signed",
  },
  manual: {
    contact: "Contractor 099",
    title: "The destination needs an independent check",
    detail: "Contact the contractor separately and compare the full receiving address before approving any payment.",
    scenario: "changed",
  },
  policy: {
    contact: "Contractor 100",
    title: "An authentic change would reduce privacy",
    detail: "The signature validates. The new transparent output violates the organization’s shielded-only preference.",
    scenario: "blocked",
  },
};

const element = (id) => document.getElementById(id);
let scenario = "verified";
let step = 0;
let selectedCase = "signed";
let contractor;

function renderWallet() {
  const stages = scenarios[scenario];
  const view = stages[step];
  for (const button of document.querySelectorAll("[data-scenario]")) {
    button.setAttribute("aria-pressed", String(button.dataset.scenario === scenario));
  }
  element("network").textContent = view.network ?? "Testnet · TAZ";
  element("stage-contact").textContent = contractor ?? "Alice";
  element("stage-account").textContent = contractor ? "Synthetic contractor contact" : "alice.zec";
  element("stage-title").textContent = contractor ? view.title.replaceAll("Alice", "the contractor") : view.title;
  element("stage-detail").textContent = contractor ? view.detail.replaceAll("Alice", "the contractor") : view.detail;
  element("previous").disabled = step === 0;
  element("position").textContent = `Step ${step + 1} of ${stages.length}`;
  element("next").textContent = view.action;
  element("next").disabled = step === stages.length - 1;
  element("journey-evidence").hidden = !view.evidence;
  element("outcome").replaceChildren(
    ...view.rows.map(([label, value, tone]) => {
      const row = document.createElement("div");
      const term = document.createElement("dt");
      const detail = document.createElement("dd");
      term.textContent = label;
      detail.textContent = value;
      if (tone) detail.className = tone;
      row.append(term, detail);
      return row;
    }),
  );
}

function renderQueue() {
  const entry = queue[selectedCase];
  for (const button of document.querySelectorAll("[data-case]")) {
    button.setAttribute("aria-pressed", String(button.dataset.case === selectedCase));
  }
  element("case-title").textContent = entry.title;
  element("case-description").textContent = entry.detail;
}

function openScenario(name, contact) {
  scenario = name;
  contractor = contact;
  step = 0;
  renderWallet();
}
for (const button of document.querySelectorAll("[data-scenario]")) {
  button.addEventListener("click", () => openScenario(button.dataset.scenario));
}
for (const button of document.querySelectorAll("[data-case]")) {
  button.addEventListener("click", () => {
    selectedCase = button.dataset.case;
    renderQueue();
  });
}
element("reset").addEventListener("click", () => {
  selectedCase = "signed";
  renderQueue();
  openScenario("verified");
  element("next").focus();
});
element("previous").addEventListener("click", () => {
  if (step > 0) step--;
  renderWallet();
  if (!step) element("next").focus({ preventScroll: true });
});
document.querySelector(".hero .primary").addEventListener("click", () => openScenario("journey"));
element("next").addEventListener("click", () => {
  step += 1;
  renderWallet();
  if (element("next").disabled) element("previous").focus({ preventScroll: true });
});
element("case-action").addEventListener("click", () => {
  openScenario(queue[selectedCase].scenario, queue[selectedCase].contact);
  element("walkthrough").scrollIntoView();
  element("next").focus({ preventScroll: true });
});
renderWallet();
renderQueue();
