const os = require("node:os");
const http = require("node:http");
const { once } = require("node:events");
const { performance } = require("node:perf_hooks");
const { ZNS } = require("zcashname-sdk");
const { readRegistry } = require("../../public/privateContacts");
const { expiry, rpcReply, testReceiver } = require("./fixtures");

const repeats = 25;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const stats = (samples) => {
  const sorted = [...samples].sort((a, b) => a - b);
  return {
    n: sorted.length,
    median: sorted[Math.ceil(sorted.length / 2) - 1],
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
  };
};
async function main() {
  let entries = [];
  let calls = [];
  const server = http.createServer(async (req, res) => {
    let request = "";
    for await (const chunk of req) request += chunk;
    const payload = JSON.parse(request);
    const response =
      payload.method === "list_names"
        ? rpcReply(
            entries.slice(payload.params.offset, payload.params.offset + payload.params.limit),
            entries.length,
            payload.params.offset,
          )
        : {
            jsonrpc: "2.0",
            id: payload.id,
            result: entries.find((entry) => entry.name === payload.params.query) ?? null,
          };
    const body = JSON.stringify(response);
    calls.push({
      requestBodyBytes: Buffer.byteLength(request),
      responseBodyBytes: Buffer.byteLength(body),
      dependsOnName: Boolean(payload.params.query),
    });
    res.setHeader("Content-Type", "application/json");
    res.end(body);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${server.address().port}/testnet`;
  const results = [];
  const stage = (calls) => ({
    requests: calls.length,
    requestBodyBytes: calls.reduce((sum, call) => sum + call.requestBodyBytes, 0),
    responseBodyBytes: calls.reduce((sum, call) => sum + call.responseBodyBytes, 0),
  });
  try {
    for (const size of [10, 100, 500, 501, 1000, 10000]) {
      entries = Array.from({ length: size }, (_, i) => ({
        name: `demo${i}`,
        address: testReceiver(i % 256),
        expires_at: expiry,
      }));
      const mode = {
        registry: () => readRegistry(url, AbortSignal.timeout(10_000)),
        baseline: (client, name) => client.resolveName(name),
      };
      for (const [clientName, request] of Object.entries(mode)) {
        const samples = [];
        let sampledHeapHighWaterBytes = 0;
        calls = [];
        for (let run = 0; run < repeats; run++) {
          const baseline = new ZNS({ network: "testnet", url });
          const before = process.memoryUsage().heapUsed;
          const startIndex = calls.length;
          const initial = performance.now();
          const snapshot = await request(baseline, "demo0");
          const first = performance.now();
          if (clientName === "registry" && !snapshot.entries.get("demo0"))
            throw new Error("Synthetic name unavailable");
          const start = stage(calls.slice(startIndex));
          const lookupStart = performance.now();
          if (clientName === "registry") {
            for (let i = 0; i < 1000; i++) {
              if (!snapshot.entries.get(`demo${i % size}`)) throw new Error("Synthetic lookup failed");
            }
          }
          const lookup = clientName === "registry" ? (performance.now() - lookupStart) / 1000 : null;
          const updateIndex = calls.length;
          const updateStart = performance.now();
          await request(baseline, "demo0");
          const update = stage(calls.slice(updateIndex));
          const heapAtEnd = process.memoryUsage().heapUsed;
          sampledHeapHighWaterBytes = Math.max(sampledHeapHighWaterBytes, before, heapAtEnd);
          samples.push({
            firstMs: first - initial,
            localLookupMs: lookup,
            updateMs: performance.now() - updateStart,
            start,
            update,
            heapDeltaAtEndBytes: heapAtEnd - before,
          });
        }
        const beforeIdle = calls.length;
        await delay(250);
        results.push({
          client: clientName,
          rows: size,
          firstMs: stats(samples.map((s) => s.firstMs)),
          updateMs: stats(samples.map((s) => s.updateMs)),
          localLookupMs: clientName === "registry" ? stats(samples.map((s) => s.localLookupMs)) : null,
          sampledHeapHighWaterBytes,
          requestCount: calls.length,
          nameDependentRequests: calls.filter((c) => c.dependsOnName).length,
          idle: { ms: 250, requests: calls.length - beforeIdle },
          samples,
        });
      }
    }
  } finally {
    server.close();
  }
  console.log(
    JSON.stringify(
      {
        environment: {
          os: os.release(),
          platform: os.platform(),
          arch: os.arch(),
          cpu: os.cpus()[0]?.model,
          node: process.version,
        },
        scope: "Local Node HTTP, body bytes only; SDK 0.12.0 resolver model; no native validation or wallet sync",
        results,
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
