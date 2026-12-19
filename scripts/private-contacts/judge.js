const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { businessScenario, cli } = require("./business-scenario");

async function main() {
  const json = process.argv.includes("--json");
  const steps = [];
  const addon = path.resolve(__dirname, "../../src/native.node");
  if (!fs.existsSync(addon) || !fs.existsSync(cli)) {
    throw new Error(
      "Run yarn neon and cargo build --locked --release --manifest-path native/Cargo.toml --example contact_key first.",
    );
  }
  const run = (label, command, args) => {
    const result = spawnSync(command, args, { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
    if (result.status !== 0)
      throw new Error([label, result.error?.message, result.stdout, result.stderr].filter(Boolean).join("\n"));
    const lines = result.stdout.split("\n").map((line) => line.trim());
    const native = command === "cargo";
    const performed = lines.filter((line) =>
      native ? line.startsWith("test contact_update_tests::") : /^ok \d+ /.test(line),
    );
    const checks = performed.filter((line) => (native ? line.endsWith(" ... ok") : !/# (SKIP|TODO)\b/i.test(line)));
    if (
      !checks.length ||
      checks.length !== performed.length ||
      (native && !checks.some((line) => line.includes("published_bonsai_vector_130")))
    ) {
      throw new Error(`${label}: a required check was skipped or not executed`);
    }
    steps.push({ label, checks, status: "PASS" });
  };
  run("Published Bonsai vector and native protocol", "cargo", [
    "test",
    "--locked",
    "--offline",
    "--release",
    "--manifest-path",
    "native/Cargo.toml",
    "--lib",
    "contact_update_tests",
  ]);
  run("Contact continuity and payment review regression", process.execPath, [
    "--test",
    "scripts/private-contacts/verify.test.js",
    "scripts/private-contacts/signed-updates.test.js",
  ]);
  const business = await businessScenario();
  steps.push({ label: "100 contractors, native imports, recovery and fresh review", status: "PASS" });
  if (json) console.log(JSON.stringify({ status: "PASS", steps, business }, null, 2));
  else {
    console.log("ZINGO PRIVATE CONTACTS — OFFLINE VERIFICATION");
    for (const step of steps) console.log(`PASS  ${step.label}${step.checks ? ` (${step.checks.length} tests)` : ""}`);
    console.log(`Additional resolver requests: ${business.aggregate.additionalResolverQueries}`);
    console.log("Production native verifier, synthetic registry and payment review only. No broadcast.");
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
