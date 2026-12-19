const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createServer } = require("node:http");
const { resolve } = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { ZNS: Pinned } = require("zcashname-sdk");
const { createRegistry, readRegistry } = require("../../public/privateContacts");
const { createContactSentinel } = require("../../public/contactSentinel");
const { rpcReply, sentinelRows } = require("./fixtures");
const { nativeValidation } = require("./privacy-lab");

const stages = ["A", "changed", "restored"];
const inputs = ["alice", "bob", "max", "alice", "absent"];
const fixtureRows = (stage) =>
  sentinelRows(stage).map((row) => ({ ...row, expires_at: "4102444800", last_action: "claim" }));

async function run(mode, monitored, Modern) {
  let stage = "A";
  let snapshotCount = 0;
  const trace = [];
  const started = performance.now();
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    const rows = fixtureRows(stage);
    const listing = body.method === "list_names" || (body.method === "resolve" && !body.params?.query);
    const result =
      body.method === "list_names"
        ? rpcReply(rows).result
        : listing
          ? rows
          : body.method === "reverse_lookup"
            ? { items: [], total: 0, offset: 0, limit: 50 }
            : (rows.find(({ name }) => name === body.params.query) ?? null);
    const reply = JSON.stringify({ jsonrpc: "2.0", id: body.id, result });
    trace.push({
      method: body.method,
      kind: listing ? "snapshot" : body.method === "reverse_lookup" ? "address" : "name",
      bodyBytes: Buffer.byteLength(raw),
      responseBytes: Buffer.byteLength(reply),
      elapsedMs: performance.now() - started,
    });
    if (listing) snapshotCount++;
    res.writeHead(200, { "Content-Type": "application/json" }).end(reply);
  });
  let registry;
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const url = `http://127.0.0.1:${server.address().port}/testnet`;
    let tick;
    let sdk;
    let records = Object.fromEntries(
      sentinelRows()
        .slice(0, monitored)
        .map((row) => [row.name, row.address]),
    );
    const sentinel = createContactSentinel({
      read: () => records,
      write: (_, value) => {
        records = value;
      },
    });
    if (mode === "wallet") {
      registry = createRegistry({
        load: (signal) => readRegistry(url, signal),
        validateAddress: nativeValidation,
        accept: (entries) => sentinel.observe("fixture", entries),
        schedule: (refresh) => {
          tick = refresh;
        },
      });
      await registry.start();
    } else sdk = new (mode === "latest" ? Modern : Pinned)({ network: "testnet", url, timeout: 5000 });
    const lookup = async (name) => (registry ? registry.lookup(name).address : (await sdk.resolveName(name))?.address);
    const stagesMeasured = [];
    for (const [index, next] of stages.entries()) {
      stage = next;
      if (index && registry) await tick();
      if (mode === "latest") {
        const expires = performance.now() + 35000;
        while (snapshotCount <= index && performance.now() < expires) await delay(20);
        assert.equal(snapshotCount, index + 1, "Expected the SDK's real scheduled refresh");
      }
      const before = trace.length;
      const addresses = await Promise.all(inputs.map(lookup));
      const expected = fixtureRows(stage);
      assert.deepEqual(
        addresses,
        inputs.map((name) => expected.find((row) => row.name === name)?.address),
      );
      stagesMeasured.push({ stage, searchRequests: trace.length - before, correctLookups: addresses.length });
    }
    const summary = registry ? sentinel.summary("fixture", registry.lookup) : undefined;
    const workload = [...trace];
    const controls = [];
    if (mode === "latest") {
      await sdk.resolveNameOnServer("alice");
      await sdk.reverseLookup(sentinelRows()[0].address);
      controls.push(...trace.slice(workload.length));
      assert.deepEqual(
        controls.map(({ kind }) => kind),
        ["name", "address"],
      );
    }
    const totals = (kind) => workload.filter((entry) => entry.kind === kind).length;
    return {
      mode,
      monitored,
      stages: stagesMeasured,
      requests: workload.length,
      names: totals("name"),
      addresses: totals("address"),
      snapshots: totals("snapshot"),
      requestBytes: workload.reduce((sum, request) => sum + request.bodyBytes, 0),
      responseBytes: workload.reduce((sum, request) => sum + request.responseBytes, 0),
      matches: summary?.matches,
      attention: summary?.attention.length,
      trace: workload,
      positiveControls: controls,
    };
  } finally {
    registry?.stop();
    server.closeAllConnections();
    if (server.listening) await new Promise((resolve) => server.close(resolve));
  }
}

async function main() {
  const directory = resolve(process.argv[2] ?? "");
  const pkg = require(`${directory}/package.json`);
  assert.equal(pkg.name, "zcashname-sdk");
  assert.equal(pkg.version, "0.19.0");
  const { ZNS } = require(`${directory}/${pkg.main}`);
  const observed = await Promise.all([run("pinned", 0), run("latest", 0, ZNS), run("wallet", 0), run("wallet", 100)]);
  assert.deepEqual(
    observed.slice(2).map((result) => result.trace.map((x) => x.kind)),
    Array(2).fill(Array(3).fill("snapshot")),
  );
  console.log(
    JSON.stringify(
      {
        provenance: "Synthetic loopback; two real 30s timers in SDK 0.19.0",
        recordedAt: new Date().toISOString(),
        sdkPinned: "0.12.0",
        sdkLatest: pkg.version,
        observed,
      },
      null,
      2,
    ),
  );
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
