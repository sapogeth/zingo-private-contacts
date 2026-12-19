const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const { execFileSync } = require("node:child_process");
const { createContactSentinel } = require("../../public/contactSentinel");
const { createRegistry } = require("../../public/privateContacts");
const { createSignedContactUpdates, keyId } = require("../../public/signedContactUpdates");
const { A, B, expiry } = require("./fixtures");

const wallet = "synthetic";
const n = 30;
const warmup = 5;

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    n: values.length,
    medianMs: (sorted[Math.floor((values.length - 1) / 2)] + sorted[Math.floor(values.length / 2)]) / 2,
    p95Ms: sorted[Math.ceil(values.length * 0.95) - 1],
    samplesMs: values,
  };
}

async function run(directory, publicKey, diverse = false, fixtureGenerationWallMs) {
  const native = require("../../src/native.node");
  const fingerprint = await keyId(publicKey);
  const names = ["alice", "contact2", "contact3"];
  const fixtures = names.map((_name, i) =>
    fs.readFileSync(path.join(directory, i ? `valid-${i + 1}.zcontact` : "valid.zcontact"), "utf8"),
  );
  const generated = diverse ? JSON.parse(fs.readFileSync(path.join(directory, "addresses.json"), "utf8")) : undefined;
  const changedAddresses = fixtures.map((fixture) => JSON.parse(fixture).destination);
  const verify = async (data, key) => JSON.parse(await native.verify_contact_update(data, key));
  const capability = async (address) => {
    const result = JSON.parse(await native.contact_capability(address, "test"));
    return result.ok && result.capability;
  };
  const archive = [];
  const incremental = [];
  let archiveCalls = 0;
  let incrementalCalls = 0;
  for (let sample = -warmup; sample < n; sample++) {
    let started = performance.now();
    for (const fixture of fixtures) {
      if (!(await verify(fixture, publicKey)).ok) throw new Error("Archive fixture rejected");
      if (sample >= 0) archiveCalls++;
    }
    if (sample >= 0) archive.push(performance.now() - started);
    started = performance.now();
    if (!(await verify(fixtures[2], publicKey)).ok) throw new Error("New fixture rejected");
    if (sample >= 0) {
      incremental.push(performance.now() - started);
      incrementalCalls++;
    }
  }

  const counts = {};
  for (const size of diverse ? [100, 1_000, 10_000] : [10, 100, 1_000, 10_000]) {
    const labels = [...names, ...Array.from({ length: size - 3 }, (_, i) => `fixture${i}`)];
    const initial = new Map(
      labels.map((name, index) => [name, { address: generated?.[index] ?? A, expiresAt: Number(expiry) * 1000 }]),
    );
    const changed = new Map(initial);
    for (const [index, name] of names.entries())
      changed.set(name, { ...initial.get(name), address: diverse ? changedAddresses[index] : B });
    const restored = new Map(changed);
    restored.set("contact3", initial.get("contact3"));
    const values = {
      ...(diverse && { decoding: [] }),
      initial: [],
      unchanged: [],
      changed: [],
      imports: [],
      accepted: [],
      restoration: [],
      codec: [],
    };
    let resolverReads = 0;
    let verifications = 0;
    let monitorVerifications = 0;
    let registryDecoderCalls = 0;
    let standaloneDecoderCalls = 0;
    const rssAfterRestorationBytes = [];
    for (let sample = -warmup; sample < n; sample++) {
      const recorded = sample >= 0;
      let records = Object.fromEntries(
        labels.map((name) => [name, { address: initial.get(name).address, key: publicKey, fingerprint, sequence: 0 }]),
      );
      let codecMs = 0;
      let entries = initial;
      let tick;
      const sentinel = createContactSentinel({
        read: () => records,
        write: (_wallet, next) => {
          const start = performance.now();
          records = JSON.parse(JSON.stringify(next));
          codecMs += performance.now() - start;
        },
      });
      const registry = createRegistry({
        load: async () => {
          if (recorded) resolverReads++;
          return { entries };
        },
        validateAddress: (address) => {
          if (recorded) registryDecoderCalls++;
          return capability(address);
        },
        schedule: (callback) => {
          tick = callback;
        },
        accept: (snapshot) => sentinel.observe(wallet, snapshot),
      });
      const service = createSignedContactUpdates({
        registry,
        sentinel,
        generation: () => 0,
        invalidate() {},
        id: () => "synthetic-only",
        verify: (data, key) => {
          if (recorded) verifications++;
          return verify(data, key);
        },
      });
      const time = async (name, action) => {
        const started = performance.now();
        const result = await action();
        if (recorded) values[name].push(performance.now() - started);
        return result;
      };
      if (diverse) {
        await time("decoding", async () => {
          for (let i = 0; i < size; i += 16) {
            const batch = generated.slice(i, Math.min(i + 16, size));
            if (recorded) standaloneDecoderCalls += batch.length;
            if (!(await Promise.all(batch.map(capability))).every(Boolean)) throw new Error("Invalid testnet fixture");
          }
        });
      }
      const before = verifications;
      await time("initial", registry.start);
      await time("unchanged", tick);
      entries = changed;
      await time("changed", tick);
      if (registry.describe().kind !== "ready") throw new Error("Fixture snapshot rejected");
      const afterMonitoring = verifications;
      monitorVerifications += afterMonitoring - before;
      // Each successful staging replaces the previous staged review. Only the
      // final (Alice) review is accepted in this workload.
      const one = await time("imports", async () => {
        let last;
        for (const index of [1, 2, 0]) {
          last = await service.stage(wallet, names[index], 1, async () => fixtures[index]);
          if (!last.ok) throw new Error(`Fixture import rejected: ${last.error}`);
        }
        return last;
      });
      const accepted = await time("accepted", () => service.accept(wallet, one.token, 1, async () => true));
      if (!accepted.ok) throw new Error("Synthetic acceptance rejected");
      const beforeRestoration = verifications;
      entries = restored;
      await time("restoration", tick);
      if (sentinel.summary(wallet, registry.lookup).attention.length !== 2 || !records.contact3.interrupted) {
        throw new Error("Unexpected restored contact state");
      }
      monitorVerifications += verifications - beforeRestoration;
      if (recorded) {
        values.codec.push(codecMs);
        rssAfterRestorationBytes.push(process.memoryUsage.rss());
      }
      registry.stop();
    }
    counts[size] = {
      ...Object.fromEntries(Object.entries(values).map(([name, samples]) => [name, stats(samples)])),
      uniqueInitialAddresses: new Set(Array.from(initial.values(), ({ address }) => address)).size,
      uniqueChangedAddresses: new Set(Array.from(changed.values(), ({ address }) => address)).size,
      registryDecoderCalls,
      standaloneDecoderCalls,
      rssAfterRestorationBytes,
      resolverReads,
      additionalResolverRequests: resolverReads - n * 4,
      verificationCalls: verifications,
      monitoringVerificationCalls: monitorVerifications,
    };
  }
  const metadata = {
    dateUtc: new Date().toISOString(),
    host: process.platform,
    os: require("node:os").release(),
    cpu: require("node:os").cpus()[0]?.model,
    ramBytes: require("node:os").totalmem(),
    node: process.version,
    baseCommit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    warmup,
    n,
    nativeBuild: "release",
    dependency: "zpq-blake2-160 0.4.0",
    rustc: execFileSync("rustc", ["--version"], { encoding: "utf8" }).trim(),
    sourceBlob: execFileSync("git", ["hash-object", __filename], { encoding: "utf8" }).trim(),
  };
  console.log(
    JSON.stringify(
      {
        provenance: "Synthetic local registry, application state machine and production native verifier",
        metadata,
        ...(fixtureGenerationWallMs === undefined ? {} : { fixtureGenerationWallMs }),
        workloadAddressDiversity: diverse ? "Unique initial and changed destinations" : "Two destinations reused",
        workload: {
          repeatedArchive: stats(archive),
          newlyPresented: stats(incremental),
          archiveCalls,
          incrementalCalls,
        },
        contacts: counts,
      },
      null,
      2,
    ),
  );
}

async function main() {
  if (!process.argv.includes("--generate-diverse")) {
    return run(process.argv[2], process.argv[3], process.argv.includes("--diverse"));
  }
  const { cli } = require("./business-scenario");
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "zingo-diversity-"));
  const folder = path.join(temporary, "public");
  try {
    const started = performance.now();
    const { publicKey } = JSON.parse(execFileSync(cli, ["diversity-fixture", folder], { encoding: "utf8" }));
    const fixtureGenerationWallMs = performance.now() - started;
    await run(folder, publicKey, true, fixtureGenerationWallMs);
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}

if (require.main === module)
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
