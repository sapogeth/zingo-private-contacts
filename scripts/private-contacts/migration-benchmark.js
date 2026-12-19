const fs = require("node:fs");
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

async function run(directory, publicKey) {
  const native = require("../../src/native.node");
  const fingerprint = await keyId(publicKey);
  const names = ["alice", "contact2", "contact3"];
  const fixtures = names.map((_name, i) =>
    fs.readFileSync(path.join(directory, i ? `valid-${i + 1}.zcontact` : "valid.zcontact"), "utf8"),
  );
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
  for (const size of [10, 100, 1_000, 10_000]) {
    const labels = [...names, ...Array.from({ length: size - 3 }, (_, i) => `fixture${i}`)];
    const initial = new Map(labels.map((name) => [name, { address: A, expiresAt: Number(expiry) * 1000 }]));
    const changed = new Map(initial);
    for (const name of names) changed.set(name, { ...initial.get(name), address: B });
    const restored = new Map(changed);
    restored.set("contact3", initial.get("contact3"));
    const values = { initial: [], unchanged: [], changed: [], imports: [], accepted: [], restoration: [], codec: [] };
    let resolverReads = 0;
    let verifications = 0;
    let monitorVerifications = 0;
    for (let sample = -warmup; sample < n; sample++) {
      const recorded = sample >= 0;
      let records = Object.fromEntries(
        labels.map((name) => [name, { address: A, key: publicKey, fingerprint, sequence: 0 }]),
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
        validateAddress: capability,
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
      if (recorded) values.codec.push(codecMs);
      registry.stop();
    }
    counts[size] = {
      ...Object.fromEntries(Object.entries(values).map(([name, samples]) => [name, stats(samples)])),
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
  };
  console.log(
    JSON.stringify(
      {
        provenance: "Synthetic local registry, application state machine and production native verifier",
        metadata,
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

if (require.main === module) {
  run(process.argv[2], process.argv[3]).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
