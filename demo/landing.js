"use strict";

const legacySections = new Set(["walkthrough", "verify", "contractors", "privacy", "performance", "desktop-receipt"]);
if (legacySections.has(location.hash.slice(1))) location.replace("demo/index.html" + location.search + location.hash);

const relationships = {
  people: "People independently confirm an address or public key before trusting a contact.",
  wallets: "Wallets compare the current recipient with saved verification and require a fresh review after a change.",
  apps: "Applications verify a signed statement against their expected audience, resource and action.",
  devices: "A device presents a scoped grant. The local service checks the signature, expiry and replay state.",
};
const nodes = [...document.querySelectorAll("[data-participant]")];
const description = document.getElementById("relationship");
for (const node of nodes) {
  node.addEventListener("click", () => {
    for (const item of nodes) item.setAttribute("aria-pressed", String(item === node));
    description.textContent = relationships[node.dataset.participant];
  });
}
