const { performance } = require("node:perf_hooks");
const { createRegistry, collectRegistry } = require("../../public/privateContacts");
const { createContactSentinel } = require("../../public/contactSentinel");
const { testReceiver, expiry, rpcReply } = require("./fixtures");
const { nativeValidation } = require("./privacy-lab");

const samples = 30;
const sizes = [10, 100, 500, 1_000];
const addresses = Array.from({ length: 250 }, (_, index) => testReceiver(index + 1));
const rows = Array.from({ length: 10_000 }, (_, index) => ({
  name: `entry${index}`,
  address: addresses[index % addresses.length],
  expires_at: expiry,
}));
const changed = rows.map((row, index) =>
  index < 1_000 ? { ...row, address: addresses[(index + 1) % addresses.length] } : row,
);
const offsets = Array.from({ length: rows.length / 500 }, (_, index) => index * 500);
const pages = (data) =>
  new Map(
    offsets.map((offset) => [offset, JSON.stringify(rpcReply(data.slice(offset, offset + 500), data.length, offset))]),
  );
const normalPages = pages(rows);
const changedPages = pages(changed);

function metrics(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    n: sorted.length,
    medianMs: Number(
      ((sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2).toFixed(4),
    ),
    p95Ms: Number(sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(4)),
    samplesMs: values,
  };
}

async function run() {
  const syncUnchanged = [];
  const syncUpdated = [];
  const decode = [];
  const results = new Map(
    sizes.map((size) => [
      size,
      {
        unchanged: [],
        updated: [],
        lookup: [],
        overview: [],
        persist: [],
        writes: 0,
      },
    ]),
  );
  let pageCalls = 0;
  const load = (pages, signal) =>
    collectRegistry((offset) => {
      pageCalls++;
      return pages.get(offset);
    }, signal);
  const cancel = () => {};
  const registry = createRegistry({
    load: (signal) => load(normalPages, signal),
    validateAddress: async () => true,
    schedule: cancel,
    cancel,
  });
  await registry.start();
  const before = process.memoryUsage();
  for (let sample = 0; sample < samples; sample++) {
    const signal = new AbortController().signal;
    let start = performance.now();
    const normal = await load(normalPages, signal);
    syncUnchanged.push(performance.now() - start);
    start = performance.now();
    const edited = await load(changedPages, signal);
    syncUpdated.push(performance.now() - start);
    start = performance.now();
    for (let offset = 0; offset < addresses.length; offset += 16) {
      const batch = await Promise.all(addresses.slice(offset, offset + 16).map(nativeValidation));
      if (!batch.every(Boolean)) throw new Error("Native decoder rejected an address");
    }
    decode.push(performance.now() - start);

    for (const [size, result] of results) {
      let records = Object.fromEntries(rows.slice(0, size).map(({ name, address }) => [name, address]));
      let writeCost = 0;
      const sentinel = createContactSentinel({
        read: () => records,
        write: (_wallet, next) => {
          const started = performance.now();
          const serialized = JSON.stringify(next);
          records = JSON.parse(serialized);
          writeCost += performance.now() - started;
          result.writes++;
        },
      });
      start = performance.now();
      sentinel.observe("fixture", normal.entries);
      result.unchanged.push(performance.now() - start);
      start = performance.now();
      sentinel.observe("fixture", edited.entries);
      result.updated.push(performance.now() - start - writeCost);
      result.persist.push(writeCost);
      start = performance.now();
      const summary = sentinel.summary("fixture", registry.lookup);
      result.overview.push(performance.now() - start);
      if (summary.attention.length !== size) throw new Error("Unexpected synthetic Sentinel result");
      start = performance.now();
      for (const { name } of rows.slice(0, size)) registry.lookup(name);
      result.lookup.push(performance.now() - start);
    }
  }
  const after = process.memoryUsage();
  registry.stop();
  console.log(
    JSON.stringify(
      {
        provenance: "Synthetic in-process pages and native testnet decoding",
        registryRecords: rows.length,
        nativeUniqueAddresses: addresses.length,
        scheduledPageReads: pageCalls,
        additionalMonitoringRequests: pageCalls - (samples * 2 + 1) * offsets.length * 2,
        registrySynchronization: { unchanged: metrics(syncUnchanged), updated: metrics(syncUpdated) },
        nativeDecoding: metrics(decode),
        contactCounts: Object.fromEntries(
          [...results].map(([size, { writes, ...times }]) => [
            size,
            { writes, ...Object.fromEntries(Object.entries(times).map(([key, values]) => [key, metrics(values)])) },
          ]),
        ),
        memoryBytes: {
          before: { rss: before.rss, heapUsed: before.heapUsed },
          after: { rss: after.rss, heapUsed: after.heapUsed },
        },
      },
      null,
      2,
    ),
  );
}

if (require.main === module)
  run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
