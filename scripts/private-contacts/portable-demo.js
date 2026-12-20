// Entry point for the unpacked, fixture-only desktop demo.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
const { once } = require("node:events");
const { app } = require("electron");
const { prepare, fixture } = require("./demo");

async function run() {
  const profile = prepare({ sentinel: true });
  const signed = path.join(profile, "signed");
  const cli = path.resolve(__dirname, "../../native/target/release/examples/contact_key");
  const { publicKey, fingerprint } = JSON.parse(execFileSync(cli, ["fixture", signed], { encoding: "utf8" }));
  const resolver = fixture(profile, { port: 0 });
  await once(resolver, "listening");

  for (const key of Object.keys(process.env)) {
    if (key.startsWith("ZINGO_PRIVATE_CONTACTS_")) delete process.env[key];
  }
  Object.assign(process.env, {
    ZINGO_PRIVATE_CONTACTS_PORTABLE_DEMO: "1",
    ZINGO_PRIVATE_CONTACTS_DEMO_DIR: profile,
    ZINGO_PRIVATE_CONTACTS_FIXTURE: "1",
    ZINGO_PRIVATE_CONTACTS_RECORDING: "1",
    ZINGO_PRIVATE_CONTACTS_UI_FIXTURE_PORT: String(resolver.address().port),
  });

  console.log("Zingo Private Contacts · Experimental wallet demo");
  console.log("Synthetic Testnet registry and simulated payments. Use the generated profile only.");
  console.log(`Alice's public key: ${publicKey}`);
  console.log(`Alice's fingerprint: ${fingerprint}`);
  console.log(`Signed examples: ${signed}`);
  console.log(
    "After the initial review opens, type changed and press Return here. Other stages: restored, offline, A.",
  );
  if (process.stdin.isTTY) {
    const input = readline.createInterface({ input: process.stdin });
    input.on("line", (line) => {
      const stage = line.trim();
      if (!["A", "changed", "restored", "offline"].includes(stage)) {
        console.log("Choose A, changed, restored or offline.");
        return;
      }
      const state = path.join(profile, "registry-state");
      fs.writeFileSync(state + ".next", stage + "\n", { mode: 0o600 });
      fs.renameSync(state + ".next", state);
      console.log(`Synthetic registry stage: ${stage}`);
    });
    app.once("will-quit", () => input.close());
  }

  app.once("will-quit", () => resolver.close());
  app.on("window-all-closed", () => app.quit());
  require("../../build/electron");
}

run().catch((error) => {
  console.error(`Could not launch the isolated wallet: ${error.message}`);
  app.exit(1);
});
