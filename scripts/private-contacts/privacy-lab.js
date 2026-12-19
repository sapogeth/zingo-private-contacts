const http = require("node:http");
const { once } = require("node:events");
const { performance } = require("node:perf_hooks");
const { ZNS } = require("zcashname-sdk");
const { createRegistry, readRegistry } = require("../../public/privateContacts");
const { createContactSentinel } = require("../../public/contactSentinel");
const { rpcReply, sentinelRows } = require("./fixtures");
const { readReport, renderPerformance } = require("./performance-lab");

const searches = ["alice", "bob"];

function measure(trace, durationMs) {
  return {
    totalRequests: trace.length,
    nameDependentRequests: trace.filter(({ body }) => body.method === "resolve").length,
    scheduledSnapshotRequests: trace.filter(({ body }) => body.method === "list_names").length,
    requestBodyBytes: trace.reduce((sum, request) => sum + request.bytes, 0),
    responseBodyBytes: trace.reduce((sum, request) => sum + request.responseBytes, 0),
    durationMs: Math.round(durationMs * 10) / 10,
    requests: trace.map(({ body }) => body),
  };
}

async function compare({ monitored = 100, validateAddress = nativeValidation } = {}) {
  let stage = "A";
  let trace = [];
  const resolver = http.createServer(async (request, response) => {
    if (request.method !== "POST" || request.url !== "/testnet") return response.writeHead(404).end();
    let raw = "";
    for await (const chunk of request) raw += chunk;
    const body = JSON.parse(raw);
    const rows = sentinelRows(stage);
    const reply =
      body.method === "list_names"
        ? rpcReply(rows)
        : { jsonrpc: "2.0", id: body.id, result: rows.find(({ name }) => name === body.params?.query) ?? null };
    const payload = JSON.stringify(reply);
    trace.push({ body, bytes: Buffer.byteLength(raw), responseBytes: Buffer.byteLength(payload) });
    response.setHeader("Content-Type", "application/json");
    response.end(payload);
  });
  const wallet = "synthetic";
  let records = Object.fromEntries(
    sentinelRows()
      .slice(0, monitored)
      .map(({ name, address }) => [name, address]),
  );
  const sentinel = createContactSentinel({
    read: () => records,
    write: (_wallet, next) => {
      records = next;
    },
  });
  let registry;
  try {
    resolver.listen(0, "127.0.0.1");
    await once(resolver, "listening");
    const url = `http://127.0.0.1:${resolver.address().port}/testnet`;
    const sdk = new ZNS({ network: "testnet", url });
    let started = performance.now();
    for (const name of searches) {
      if (!(await sdk.resolveName(name))) throw new Error("The SDK did not resolve the synthetic contact");
    }
    const baseline = { ...measure(trace, performance.now() - started), locallyResolved: 0, monitored: 0, attention: 0 };
    trace = [];
    let refresh;
    registry = createRegistry({
      load: (signal) => readRegistry(url, signal),
      validateAddress,
      accept: (entries) => sentinel.observe(wallet, entries),
      schedule: (callback) => {
        refresh = callback;
      },
    });
    started = performance.now();
    await registry.start();
    const locallyResolved = searches.filter((name) => registry.lookup(name).ok).length;
    stage = "changed";
    await refresh();
    stage = "restored";
    await refresh();
    if (registry.describe().kind !== "ready") throw new Error("The shared fixture snapshot failed");
    const summary = sentinel.summary(wallet, registry.lookup);
    const shared = {
      ...measure(trace, performance.now() - started),
      locallyResolved,
      monitored: summary.monitored,
      attention: summary.attention.length,
      matches: summary.matches,
    };
    return { provenance: "Synthetic loopback fixture", baseline, shared };
  } finally {
    registry?.stop();
    if (resolver.listening) {
      resolver.closeAllConnections();
      resolver.close();
      await once(resolver, "close");
    }
  }
}

async function nativeValidation(address) {
  const decoded = JSON.parse(await require("../../src/native.node").parse_address(address));
  return decoded.status === "success" && decoded.chain_name === "test";
}

const metrics = [
  ["Total resolver requests", "totalRequests"],
  ["Name-dependent requests", "nameDependentRequests"],
  ["Scheduled snapshot requests", "scheduledSnapshotRequests"],
  ["Contacts resolved locally", "locallyResolved"],
  ["Monitored contacts", "monitored"],
  ["Contacts requiring attention", "attention"],
  ["Request body bytes", "requestBodyBytes"],
  ["Response body bytes", "responseBodyBytes"],
  ["Observation duration (ms)", "durationMs"],
];
const escape = (raw) => String(raw).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);

function render({ provenance, baseline, shared }) {
  const requests = (result) =>
    result.requests.map(({ method, params }) => `${method} ${JSON.stringify(params)}`).join("\n");
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Privacy Lab · Zingo Private Contacts</title>
<style>
:root{color-scheme:dark;font:16px system-ui;background:#121417;color:#f4f2eb}body{max-width:1040px;margin:0 auto;padding:28px}
header{display:flex;align-items:baseline;flex-wrap:wrap;justify-content:space-between;gap:10px}h1{margin:0;font-size:2.4rem}
small,a{color:#f4d377}a:focus-visible{outline:2px solid currentColor;outline-offset:4px}p,th{color:#dedad0}
table{width:100%;border-collapse:collapse;text-align:left;background:#1c2026;border:1px solid #383e46}
td,th{padding:9px 14px;border-bottom:1px solid #383e46;vertical-align:top}thead th{font-size:1.1rem;color:#fff}
td{font-variant-numeric:tabular-nums}pre{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:.85rem}
@media(max-width:600px){body{padding:14px}td,th{padding:7px;overflow-wrap:anywhere}}
</style>
<main><header><div><small>${escape(provenance)}</small><h1>Privacy Lab</h1></div><nav><a href="/performance">Performance</a> · <a href="/">Run again</a></nav></header>
<p>Two searches, Alice and Bob. The shared-snapshot run also checks 100 saved verifications across three fixture snapshots.</p>
<table><thead><tr><th scope="col">Resolver observation</th><th scope="col">Individual ZNS resolution</th><th scope="col">Shared registry + Contact Sentinel</th></tr></thead><tbody>
${metrics.map(([label, key]) => `<tr><th scope="row">${label}</th><td>${baseline[key]}</td><td>${shared[key]}</td></tr>`).join("")}
<tr><th scope="row">Request methods and parameters received by the resolver</th><td><pre>${escape(requests(baseline))}</pre></td><td><pre>${escape(requests(shared))}</pre></td></tr>
</tbody></table><p>Body bytes exclude HTTP headers and transport overhead. The loopback experiment measures request contents. Live Nym and production network metadata are outside its scope.</p>
</main></html>`;
}

if (require.main === module) {
  if (process.argv.includes("--json")) {
    compare()
      .then((result) => console.log(JSON.stringify(result, null, 2)))
      .catch((error) => {
        console.error(error);
        process.exitCode = 1;
      });
  } else {
    http
      .createServer(async (request, response) => {
        if (request.method !== "GET" || !["/", "/performance", "/performance.json"].includes(request.url))
          return response.writeHead(404).end();
        try {
          if (request.url === "/performance.json") {
            const report = readReport();
            return response
              .writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" })
              .end(report);
          }
          const output =
            request.url === "/performance" ? renderPerformance(JSON.parse(readReport())) : render(await compare());
          response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
          response.end(output);
        } catch {
          response.writeHead(500).end("Could not run the synthetic Privacy Lab. Check the native build.");
        }
      })
      .listen(38862, "127.0.0.1", () => console.log("Privacy Lab: http://127.0.0.1:38862"));
  }
}

module.exports = { compare, render, nativeValidation };
