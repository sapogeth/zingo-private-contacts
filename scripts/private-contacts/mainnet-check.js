const { execFileSync } = require("node:child_process");
const { performance } = require("node:perf_hooks");
const { MAINNET_ENDPOINT, TESTNET_ENDPOINT, collectRegistry } = require("../../public/privateContacts");
const { version } = require("../../package.json");

const args = new Set(process.argv.slice(2));
const chain = args.has("--testnet") ? "test" : "main";
const result = {
  status: "BLOCKED",
  applicationVersion: version,
  sampledAtUtc: new Date().toISOString(),
  runtime: { node: process.version, platform: process.platform, arch: process.arch },
  commit: null,
  workingTree: "unknown",
  network: chain === "main" ? "Mainnet" : "Testnet",
  deployment: chain === "main" ? MAINNET_ENDPOINT : TESTNET_ENDPOINT,
  rpc: "list_names",
  transport: "nym",
  nymConnection: "unverified",
  directFallback: false,
  requiredSpendingAuthority: false,
  broadcast: false,
  snapshots: [],
};

async function readSnapshot(native, temperature) {
  const started = performance.now();
  const outcome = { temperature, complete: false, validatedRecords: 0, networkValidation: "not-run" };
  result.snapshots.push(outcome);
  const snapshot = await collectRegistry(async (offset) => {
    const answer = await native.zns_nym_page(offset, chain);
    result.nymConnection = "registry responded over Nym";
    return answer;
  }, AbortSignal.timeout(180_000));
  outcome.retrievalMs = performance.now() - started;
  outcome.complete = true;
  outcome.responseBodyBytes = snapshot.bytes;
  outcome.requests = snapshot.requests;
  outcome.records = snapshot.entries.size;
  const decodeStart = performance.now();
  const addresses = [...snapshot.entries.values()];
  for (let index = 0; index < addresses.length; index += 16) {
    const validated = await Promise.all(
      addresses.slice(index, index + 16).map(async ({ address }) => {
        const parsed = JSON.parse(await native.parse_address(address));
        return parsed.status === "success" && parsed.chain_name === chain;
      }),
    );
    outcome.validatedRecords += validated.filter(Boolean).length;
  }
  outcome.nativeValidationMs = performance.now() - decodeStart;
  outcome.networkValidation = outcome.validatedRecords === outcome.records ? "pass" : "wrong-network-or-invalid";
  if (outcome.networkValidation !== "pass") throw new Error(outcome.networkValidation);
  const time = Date.now();
  const activeNames = [...snapshot.entries].filter(([, entry]) => entry.expiresAt > time).map(([name]) => name);
  outcome.activeRecords = activeNames.length;
  if (!activeNames.length) throw new Error("no-active-registrations");
  const lookup = (name) => {
    const entry = snapshot.entries.get(name);
    return entry?.expiresAt > time ? entry.address : undefined;
  };
  for (let index = 0; index < 5; index++) lookup(activeNames[index % activeNames.length]);
  const samples = [];
  for (let index = 0; index < 1000; index++) {
    const start = performance.now();
    if (!lookup(activeNames[index % activeNames.length])) throw new Error("local-lookup");
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  outcome.localLookup = {
    samples: samples.length,
    warmups: 5,
    medianMs: samples[499],
    p95Ms: samples[949],
    p99Ms: samples[989],
  };
}

async function main() {
  try {
    result.commit = execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    const changes = execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" });
    result.workingTree = changes.trim() ? "modified" : "clean";
  } catch {
    // A source archive still runs the check without Git metadata.
  }
  let native;
  try {
    native = require("../../src/native.node");
    await readSnapshot(native, "new Nym client");
    if (args.has("--warm")) await readSnapshot(native, "same Nym client");
    result.status = "PASS";
  } catch (error) {
    const message = error.message ?? "";
    const reasons = {
      incomplete: "Registry pagination or response schema rejected",
      network: "Registry returned an RPC error",
      "wrong-network-or-invalid": "A registry address failed native network validation",
      "no-active-registrations": "Snapshot contains no active registrations",
      "local-lookup": "Local lookup did not find an active registration",
    };
    result.reason =
      reasons[message] ??
      (error.code === "MODULE_NOT_FOUND" ? "Run yarn neon first" : "Nym transport failed or timed out");
    result.status = ["incomplete", "wrong-network-or-invalid", "local-lookup"].includes(message) ? "FAIL" : "BLOCKED";
  } finally {
    native?.stop_zns_nym();
  }
  if (args.has("--json")) console.log(JSON.stringify(result, null, 2));
  else {
    console.log(`${result.status}  ${result.network} registry over Nym${result.reason ? ` (${result.reason})` : ""}`);
    console.log(
      `${result.deployment} · ${result.rpc} · Zingo ${result.applicationVersion} · ${result.commit ?? "source archive"}`,
    );
    for (const sample of result.snapshots) {
      if (sample.complete)
        console.log(
          `${sample.temperature}: ${sample.validatedRecords}/${sample.records} validated in ${sample.requests} shared requests (${Math.round(sample.retrievalMs)} ms retrieval)`,
        );
    }
    console.log("Spending authority: no · Broadcast: no · Direct fallback: no");
  }
  if (result.status !== "PASS") process.exitCode = result.status === "FAIL" ? 1 : 2;
}

void main();
