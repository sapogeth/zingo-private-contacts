const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { execFileSync, spawnSync } = require("node:child_process");
const { businessScenario, cli } = require("./business-scenario");
const { contactCapabilities } = require("../../public/privateContacts");
const json = process.argv.includes("--json");
const integrityOnly = process.argv.includes("--evidence");
const root = path.resolve(__dirname, "../..");

function evidenceIntegrity() {
  const start = performance.now();
  const evidence = "docs/evidence/SHA256SUMS";
  const list = fs.readFileSync(path.join(root, evidence), "utf8").trim().split("\n");
  for (const row of list) {
    const match = /^([a-f0-9]{64})  ([a-zA-Z0-9_./-]+)$/.exec(row);
    if (!match) throw new Error("Invalid evidence checksum entry");
    const [, expected, filename] = match;
    const resolved = path.resolve(root, filename);
    if (!resolved.startsWith(root + path.sep)) throw new Error("Evidence path escapes the repository");
    const sha = createHash("sha256").update(fs.readFileSync(resolved)).digest("hex");
    if (sha !== expected) throw new Error(`Evidence checksum mismatch for ${filename}`);
  }
  return {
    label: "Recorded evidence integrity",
    status: "PASS",
    files: list.length,
    scope: "Bytes match the recorded SHA-256 list. This does not authenticate the publisher or rerun functional tests.",
    mode: "offline",
    evidence,
    durationMs: Math.round(performance.now() - start),
  };
}

function sourceRevision() {
  const git = (...args) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  try {
    if (git("rev-parse", "--show-prefix") === "") {
      return { commit: git("rev-parse", "HEAD"), workingTree: git("status", "--porcelain") ? "modified" : "clean" };
    }
  } catch {
    // Source archives can still run the checks.
  }
  return { commit: null, workingTree: "NOT VERIFIED" };
}

async function main() {
  const source = sourceRevision();
  const steps = [evidenceIntegrity()];
  if (integrityOnly) {
    console.log(
      json
        ? JSON.stringify({ status: "PASS", source, steps }, null, 2)
        : `PASS  ${steps[0].files} evidence files verified · ${source.commit ?? "source archive"} · ${source.workingTree}\n${steps[0].scope}`,
    );
    return;
  }
  const addon = path.resolve(__dirname, "../../src/native.node");
  if (!fs.existsSync(addon) || !fs.existsSync(cli)) {
    const reason =
      "Run yarn neon and cargo build --locked --release --manifest-path native/Cargo.toml --example contact_key first.";
    console.log(json ? JSON.stringify({ status: "BLOCKED", reason }) : `BLOCKED  ${reason}`);
    process.exitCode = 2;
    return;
  }
  const run = (label, evidence, command, args) => {
    const start = performance.now();
    const result = spawnSync(command, args, { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
    if (result.status !== 0)
      throw new Error([label, result.error?.message, result.stdout, result.stderr].filter(Boolean).join("\n"));
    const lines = result.stdout.split("\n").map((line) => line.trim());
    const native = command === "cargo";
    const performed = lines.filter((line) => (native ? /^test [^ ]+::/.test(line) : /^ok \d+ /.test(line)));
    const checks = performed.filter((line) => (native ? line.endsWith(" ... ok") : !/# (SKIP|TODO)\b/i.test(line)));
    if (
      !checks.length ||
      checks.length !== performed.length ||
      (label.startsWith("Published") && !checks.some((line) => line.includes("published_bonsai_vector_130")))
    ) {
      throw new Error(`${label}: a required check was skipped or not executed`);
    }
    steps.push({
      label,
      checks,
      status: "PASS",
      durationMs: Math.round(performance.now() - start),
      mode: "offline",
      evidence,
    });
  };
  run("Published Bonsai vector and native protocol", "native/src/contact_update/tests.rs", "cargo", [
    "test",
    "--locked",
    "--offline",
    "--release",
    "--manifest-path",
    "native/Cargo.toml",
    "--lib",
    "contact_update_tests",
  ]);
  run("Contact continuity and payment review regression", "scripts/private-contacts/verify.test.js", process.execPath, [
    "--test",
    "scripts/private-contacts/verify.test.js",
    "scripts/private-contacts/signed-updates.test.js",
    "scripts/private-contacts/network.test.js",
  ]);
  run("Funded mock-regtest proposal; no broadcast", "native/src/private_contact_proposal_test.rs", "cargo", [
    "test",
    "--locked",
    "--offline",
    "--release",
    "--manifest-path",
    "native/Cargo.toml",
    "--lib",
    "funded_private_contact_proposal_matches_exact_payment_and_never_broadcasts",
  ]);
  for (const [script, label] of [
    ["verifier-check.js", "Bonsai WASM and native public examples, wrong key, expiry and modified data"],
    ["metrics.js", "Recorded benchmark and registry values match the site, README and submission copy"],
  ]) {
    const start = performance.now();
    const evidence = "scripts/private-contacts/" + script;
    execFileSync(process.execPath, [path.join(root, evidence)], { cwd: root, encoding: "utf8" });
    steps.push({ label, status: "PASS", mode: "offline", evidence, durationMs: Math.round(performance.now() - start) });
  }
  const start = performance.now();
  const business = await businessScenario();
  steps.push({
    label: "100 contractors, native imports, recovery and fresh review",
    status: "PASS",
    mode: "synthetic",
    durationMs: Math.round(performance.now() - start),
    evidence: "demo/data/business.json",
  });
  steps.push({
    label: "Live Testnet and Mainnet",
    status: "SKIPPED",
    mode: "live",
    evidence: "docs/mainnet-evidence.md",
    reason: "Use the separate mainnet-check command",
  });
  steps.push({
    label: "New desktop Testnet send and recipient receipt",
    status: "REQUIRES OWNER",
    mode: "live",
    evidence: "docs/live-testnet-walkthrough.md",
    reason: "The judge command never broadcasts",
  });
  const capabilities = { testnet: contactCapabilities("test"), mainnetOptIn: contactCapabilities("main", true) };
  if (json) console.log(JSON.stringify({ status: "PASS", source, steps, capabilities, business }, null, 2));
  else {
    console.log("ZINGO PRIVATE CONTACTS — OFFLINE VERIFICATION");
    console.log(`Source ${source.commit ?? "archive"} · ${source.workingTree}`);
    for (const step of steps) {
      if (step.checks) for (const check of step.checks) console.log(`  ${check}`);
      const count = step.checks?.length;
      console.log(
        `${step.status}  ${step.label}${count ? ` (${count} test${count === 1 ? "" : "s"})` : ""}${step.reason ? ` (${step.reason})` : ""} [${step.mode}${step.durationMs === undefined ? "" : `, ${step.durationMs} ms`}] — ${step.evidence}`,
      );
    }
    console.log(
      `Synthetic contractor monitoring · additional resolver requests: ${business.aggregate.additionalResolverQueries}`,
    );
    console.log("Network policy: Testnet payments; opt-in Mainnet contacts and proposal preview.");
    console.log("Production native verifier, synthetic registry and payment review only. No broadcast.");
  }
}
main().catch((error) => {
  if (json) console.log(JSON.stringify({ status: "FAIL", reason: error.message }));
  else console.error(`FAIL  ${error.message}`);
  process.exitCode = 1;
});
