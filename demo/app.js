"use strict";

const continuity = [
  [
    "A verified recipient",
    "You previously checked Alice’s address through a separate trusted channel.",
    "Observe the change",
    "Address verified",
  ],
  [
    "The destination changed",
    "The shared snapshot points to another address. Contact Sentinel pauses the payment.",
    "Observe the restoration",
    "Payment paused",
  ],
  [
    "The old address returns",
    "Sentinel remembers the observed interruption even though the registry points back to the saved address.",
    "Open a proposed update",
    "Verification required",
  ],
  [
    "A legitimate move is proposed",
    "A new registry destination is listed and Alice supplies a file. The file still needs to match the independently pinned key.",
    "Replay invalid import",
    "Awaiting verification",
  ],
  [
    "Invalid update rejected",
    "Recorded native outcome: the verifier rejected a modified signature. Your saved address did not change.",
    "Replay valid import",
    "Payment paused",
  ],
  [
    "Bonsai signature verified",
    "Recorded native outcome: the valid file matched the previously enrolled key and the current registry destination.",
    "Review privacy",
    "User consent required",
  ],
  [
    "Review the privacy change",
    "A transparent destination can make the amount and destination public. An active shielded-only preference would block acceptance.",
    "Accept eligible update",
    "Privacy warning",
  ],
  [
    "Contact update accepted",
    "The saved contact was explicitly updated in the simulated flow. The payment review opened earlier is invalid.",
    "Open a fresh review",
    "Old review rejected",
  ],
  [
    "Fresh payment review",
    "You must review the current destination and proposal again before authorizing a payment.",
    "Complete",
    "No payment sent",
  ],
];

const business = [
  [
    "A company pays 100 contractors",
    "The operator independently checked each destination. A common registry snapshot supports monitoring without contact-specific requests.",
    "Observe three changes",
    [100, 100, 0, 0, 0, 0],
  ],
  [
    "Three payments require attention",
    "One contractor submitted a signed update. A second changed destinations without separate verification. A third submitted an update that changes payment privacy.",
    "Review the signed files",
    [100, 97, 0, 1, 0, 0],
  ],
  [
    "The operator can prioritize follow-up",
    "Recorded business result: one update is ready for acceptance, one change needs an independent check, and one signed change has a privacy warning. The active shielded-only preference blocks that change.",
    "Accept eligible update",
    [100, 97, 1, 1, 1, 0],
  ],
  [
    "Only the reviewed contact is updated",
    "The other two contacts remain paused. A fresh review is required for the accepted destination. This workflow does not authorize bulk payments.",
    "Complete",
    [100, 97, 0, 1, 1, 0],
  ],
];

const aggregateLabels = [
  "Monitored contacts",
  "Unchanged verified contacts",
  "Pending signed updates",
  "Unverified destination changes",
  "Privacy warnings",
  "Additional resolver queries",
];
const el = (id) => document.getElementById(id);
let mode = "continuity";
let step = 0;

function render() {
  const scenario = mode === "business" ? business : continuity;
  const [title, detail, action, outcome] = scenario[step];
  el("continuity").setAttribute("aria-pressed", String(mode === "continuity"));
  el("business").setAttribute("aria-pressed", String(mode === "business"));
  el("position").textContent = `Step ${step + 1} of ${scenario.length}`;
  el("stage-title").textContent = title;
  el("stage-detail").textContent = detail;
  el("next").textContent = action;
  el("next").disabled = step === scenario.length - 1;
  el("outcome").replaceChildren(
    ...(Array.isArray(outcome)
      ? aggregateLabels.map((label, index) => [label, outcome[index]])
      : [["Payment status", outcome]]
    ).flatMap(([label, value]) => {
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = label;
      dd.textContent = String(value);
      return [dt, dd];
    }),
  );
}

for (const id of ["continuity", "business"])
  el(id).addEventListener("click", () => {
    mode = id;
    step = 0;
    render();
  });
el("reset").addEventListener("click", () => {
  step = 0;
  render();
  el("next").focus();
});
el("next").addEventListener("click", () => {
  step += 1;
  render();
  if (el("next").disabled) el("reset").focus();
});
render();
