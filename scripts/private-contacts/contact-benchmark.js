const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const { createRegistry } = require("../../public/privateContacts");
const { createContactSentinel } = require("../../public/contactSentinel");
const { createSignedContactUpdates, keyId } = require("../../public/signedContactUpdates");
const { cli } = require("./business-scenario");

const warmups = 10;
const measuredSamples = 120;
const summarize = (samplesMs) => {
  const ordered = [...samplesMs].sort((left, right) => left - right);
  const quantile = (p) => ordered[Math.ceil(p * ordered.length) - 1];
  return {
    medianMs: (ordered[ordered.length / 2 - 1] + ordered[ordered.length / 2]) / 2,
    p95Ms: quantile(0.95),
    p99Ms: quantile(0.99),
    minMs: ordered[0],
    maxMs: ordered.at(-1),
    samplesMs,
  };
};

async function run() {
  if (!fs.existsSync(cli) || !fs.existsSync(path.join(__dirname, "../../src/native.node"))) {
    throw new Error("Build the native addon and contact_key release CLI first (README installation).");
  }
  const native = require("../../src/native.node");
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "zingo-contact-timings-"));
  const fixturePath = path.join(temporary, "public");
  try {
    const { publicKey, fingerprint } = JSON.parse(
      execFileSync(cli, ["diversity-fixture", fixturePath], { encoding: "utf8" }),
    );
    const file = fs.readFileSync(path.join(fixturePath, "valid.zcontact"), "utf8");
    const record = JSON.parse(file);
    const addresses = JSON.parse(fs.readFileSync(path.join(fixturePath, "addresses.json"), "utf8"));
    const capability = async (address) => {
      const parsed = JSON.parse(await native.contact_capability(address, "test"));
      return parsed.ok && parsed.capability;
    };
    const rawSamples = {
      jsonParse: [],
      keyFingerprint: [],
      nativeSignature: [],
      stagedUpdate: [],
      historyObservation: [],
    };
    const lookups = {};
    let historyRecords = { [record.name]: { address: record.previous } };
    const historySentinel = createContactSentinel({
      read: () => historyRecords,
      write: (_wallet, value) => {
        historyRecords = value;
      },
    });
    const observations = [record.destination, record.previous].map(
      (address) => new Map([[record.name, { address, expiresAt: Infinity }]]),
    );
    for (const size of [1, 100, 1000, 10_000]) {
      const entries = new Map(
        addresses.slice(0, size).map((address, index) => [`fixture${index}`, { address, expiresAt: Infinity }]),
      );
      entries.delete("fixture0");
      entries.set(record.name, { address: record.destination, expiresAt: Infinity });
      let stored = {};
      const sentinel = createContactSentinel({
        read: () => stored,
        write: (_wallet, value) => {
          stored = value;
        },
      });
      sentinel.save("test", record.name, record.previous, await capability(record.previous));
      sentinel.enroll("test", record.name, publicKey, fingerprint);
      const registry = createRegistry({ load: async () => ({ entries }), validateAddress: capability });
      await registry.start();
      try {
        const names = [...entries.keys()];
        const lookupBatches = [];
        let nativeMs;
        const signed = createSignedContactUpdates({
          registry,
          sentinel,
          id: () => "sample",
          generation: () => 1,
          invalidate: () => {},
          async verify(raw, key) {
            const result = JSON.parse(await native.verify_contact_update(raw, key));
            nativeMs = result.update?.verifyMs;
            return result;
          },
        });
        for (let i = -warmups; i < measuredSamples; i++) {
          let started = performance.now();
          for (let repetition = 0; repetition < 100; repetition++) {
            const name = names[((i + warmups) * 100 + repetition) % size];
            if (!registry.lookup(name).ok) throw new Error("Local lookup failed");
          }
          if (i >= 0) lookupBatches.push((performance.now() - started) / 100);
          if (size !== 1) continue;
          started = performance.now();
          assert.equal(JSON.parse(file).name, record.name);
          const parseMs = performance.now() - started;
          started = performance.now();
          assert.equal(await keyId(publicKey), fingerprint);
          const keyMs = performance.now() - started;
          started = performance.now();
          assert.ok((await signed.stage("test", record.name, 1, async () => file)).ok);
          const reviewMs = performance.now() - started;
          started = performance.now();
          historySentinel.observe("test", observations[(i + warmups) % 2]);
          const historyMs = performance.now() - started;
          if (i >= 0) {
            rawSamples.jsonParse.push(parseMs);
            rawSamples.keyFingerprint.push(keyMs);
            assert.ok(Number.isFinite(nativeMs));
            rawSamples.nativeSignature.push(nativeMs);
            rawSamples.stagedUpdate.push(reviewMs);
            rawSamples.historyObservation.push(historyMs);
          }
        }
        lookups[size] = {
          distinctDestinations: new Set([...entries.values()].map((row) => row.address)).size,
          ...summarize(lookupBatches),
        };
      } finally {
        registry.stop();
      }
    }
    return {
      provenance:
        "Public synthetic Testnet fixtures, native release addon, in-process registry and storage, no Nym and no payments",
      environment: {
        utc: new Date().toISOString(),
        node: process.version,
        os: `${os.platform()} ${os.release()}`,
        cpu: os.cpus()[0].model,
        ramBytes: os.totalmem(),
        nativeProfile: "release",
        bonsai: "0.4.0",
        rustc: execFileSync("rustc", ["--version"], { encoding: "utf8" }).trim(),
        source: execFileSync("git", ["hash-object", __filename], { encoding: "utf8" }).trim(),
        commit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
        workingTree: execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" }).trim() ? "modified" : "clean",
      },
      warmups,
      measuredSamples,
      lookupsPerSample: 100,
      fileBytes: Buffer.byteLength(file),
      stages: Object.fromEntries(Object.entries(rawSamples).map(([stage, samples]) => [stage, summarize(samples)])),
      lookups,
    };
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}

run()
  .then((report) => console.log(JSON.stringify(report, null, 2)))
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
