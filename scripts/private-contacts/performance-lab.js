const fs = require("node:fs");
const path = require("node:path");

const reportFile = path.resolve(__dirname, "../../docs/pq-performance-results.json");
const diverseFile = path.resolve(__dirname, "../../docs/contact-diversity-results.json");
const readReport = (diverse = false) => fs.readFileSync(diverse ? diverseFile : reportFile, "utf8");

function renderPerformance(report, diversityReport) {
  const { crypto, migration, electron } = report;
  const measured = diversityReport ?? migration;
  const suffix = diversityReport ? "?workload=diverse" : "";
  const rows = Object.entries(measured.contacts);
  const series = [
    ["unchanged", "Unchanged snapshot"],
    ["changed", "Three changed contacts"],
    ["imports", "Three signed imports"],
  ];
  const p95 = (sample) => Number(sample.p95Ms).toFixed(2);
  const measure = (value) => Number(value).toFixed(2);
  const maximum = Math.max(1, ...rows.flatMap(([, row]) => series.map(([key]) => row[key].p95Ms)));
  const chart = rows
    .map(
      ([size, row]) =>
        `<li><h3>${Number(size).toLocaleString("en-US")} contacts</h3>${series
          .map(
            ([key, title], index) =>
              `<div class="barrow"><span>${title}</span><span class="track"><span class="bar s${index}" style="--width:${(100 * row[key].p95Ms) / maximum}%"></span></span><strong>${p95(row[key])} ms</strong></div>`,
          )
          .join("")}</li>`,
    )
    .join("");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Performance · Zingo Private Contacts</title>
<style>
:root{color-scheme:dark;font:16px system-ui;background:#060b12;color:#d3e2f8}body{margin:0 auto;max-width:960px;padding:24px}
header{display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:12px}h1{font-size:2.35rem;margin:.1em 0}h2,h3{margin:.4em 0}
a{color:#a4d5ff}a:focus-visible{outline:2px solid currentColor}small,p{color:#a6b9ce}p{line-height:1.5}
section{background:#031124;border:1px solid #0b3a75;border-radius:14px;padding:16px;margin:16px 0}
dl{display:grid;grid-template-columns:1fr auto;gap:8px 18px}dd{margin:0;font-variant-numeric:tabular-nums}
ul{list-style:none;padding:0}li{border-top:1px solid #24415f;padding:8px 0}
.barrow{display:grid;grid-template-columns:minmax(90px,1fr) 2fr 86px;align-items:center;gap:10px;margin:6px 0}.track{background:#20344a;border-radius:4px;height:10px}.bar{display:block;width:var(--width);height:10px;border-radius:4px;background:#68c4ff}
.s1{background:#f2b55a}.s2{background:#68cf84}strong{text-align:right;white-space:nowrap}
</style>
<main><header><div><small>Recorded synthetic measurements · release-mode Rust</small><h1>Performance Lab</h1></div><nav><a href="/">Privacy Lab</a> · <a href="/performance.json${suffix}">Sanitized JSON</a></nav></header>
<section><h2>Bonsai verification</h2><dl>
<dt>Single signature, median / p95</dt><dd>${measure(crypto.verify.medianMs)} / ${p95(crypto.verify)} ms</dd>
<dt>Public key</dt><dd>${Number(crypto.keyBytes)} bytes</dd><dt>Signature</dt><dd>${Number(crypto.signatureBytes)} bytes</dd>
<dt>Serialized update</dt><dd>${Number(crypto.recordBytes)} bytes</dd><dt>Samples</dt><dd>${Number(crypto.samples)}</dd>
</dl></section>
<section><h2>Contact monitoring and signed imports</h2>
<nav aria-label="Workload"><a href="/performance">Two reused addresses</a> · <a href="/performance?workload=diverse">Unique addresses</a></nav>
<p><strong>${diversityReport ? "Unique testnet destinations (100 to 10,000)" : "Two reused testnet destinations (10 to 10,000)"}</strong></p>
<p>Wall-clock p95 by contact count, 30 samples per row. Monitoring performs zero signature checks. The imports series includes three local verifications through the native addon.</p>
<ul>${chart}</ul></section>
${
  electron
    ? `<section><h2>Synthetic Electron journey</h2><dl>
<dt>Import action to visible verification</dt><dd>${measure(electron.importToVerifiedMs)} ms</dd>
<dt>Accept action to refreshed trusted state</dt><dd>${measure(electron.acceptToStateMs)} ms</dd>
</dl><p>Single controlled UI scenario. It includes test-driver and rendering overhead.</p></section>`
    : ""
}
<section><h2>Methodology</h2><p>Synthetic snapshots use in-process registry inputs and the production native verifier. Registry transport and Nym latency are outside these timings. The CLI uses fresh random test keys, warmup samples and release builds. The chart shows application workloads, including three verification calls in the import path. Open the JSON for raw samples and machine metadata.</p></section>
</main></html>`;
}

module.exports = { renderPerformance, readReport };
