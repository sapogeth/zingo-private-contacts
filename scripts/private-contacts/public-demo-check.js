const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../../demo");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((hit) => hit[1]);
assert.equal(ids.length, new Set(ids).size, "duplicate HTML ids");
const evidencePath = html.match(/href="(data\/testnet-payment-[a-f0-9]{7}\.json)"/)?.[1];
assert.ok(evidencePath, "missing recorded Testnet payment");
const payment = JSON.parse(fs.readFileSync(path.join(root, evidencePath), "utf8"));
assert.equal(payment.status, "VERIFIED LIVE");
assert.equal(payment.network, "Zcash Testnet");
assert.match(payment.payment.txid, /^[a-f0-9]{64}$/);
assert.ok(payment.payment.confirmationsObserved >= 3);
const explorerUrl = `https://testnet.zcashexplorer.app/transactions/${payment.payment.txid}`;
assert.equal(payment.publicVerification.explorer, explorerUrl);
assert.ok(html.includes(`href="${explorerUrl}"`), "missing recorded transaction link");
const desktopPath = html.match(/href="(data\/desktop-testnet-[a-f0-9]{8}\.json)"/)?.[1];
assert.ok(desktopPath, "missing desktop Testnet payment");
const desktop = JSON.parse(fs.readFileSync(path.join(root, desktopPath), "utf8"));
assert.equal(desktop.status, "VERIFIED");
assert.equal(desktop.network, "Testnet");
assert.match(desktop.sourceCommit, /^[a-f0-9]{40}$/);
assert.match(desktop.txid, /^[a-f0-9]{64}$/);
assert.ok(Number.isSafeInteger(desktop.blockHeight) && desktop.blockHeight > 0);
assert.ok(desktop.recipientConfirmations >= 3);
assert.equal(desktop.totalZat, desktop.amountZat + desktop.feeZat);
const desktopExplorer = `https://api.testnet.cipherscan.app/api/tx/${desktop.txid}`;
assert.equal(desktop.explorer, desktopExplorer);
assert.ok(html.includes(`href="${desktopExplorer}"`), "missing desktop transaction link");
let assets = 0;
let bytes = Buffer.byteLength(html);

for (const [, attribute, url] of html.matchAll(/\b(href|src)="([^"]+)"/g)) {
  if (url.startsWith("#")) {
    assert.ok(ids.includes(url.slice(1)), `missing anchor ${url}`);
    continue;
  }
  if (url.startsWith("https://")) {
    assert.equal(attribute, "href", "active remote asset");
    assert.ok(
      url.startsWith("https://github.com/sapogeth/zingo-private-contacts") ||
        url === explorerUrl ||
        url === desktopExplorer,
      "unexpected outbound link",
    );
    continue;
  }
  const filename = path.resolve(root, url);
  assert.ok(!url.startsWith("/") && filename.startsWith(root + path.sep), `invalid Pages asset path ${url}`);
  const size = fs.statSync(filename).size;
  if (attribute === "src" || url.endsWith(".css")) bytes += size;
  assets++;
}
assert.ok(bytes <= 250_000, `initial assets exceed 250 kB (${bytes})`);
assert.ok(fs.existsSync(path.join(root, ".nojekyll")));
const trustPage = fs.readFileSync(path.join(root, "trust.html"), "utf8");
assert.ok(html.includes('href="trust.html"'));
assert.ok(trustPage.includes("connect-src 'none'"));
for (const [, url] of trustPage.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
  const asset = path.resolve(root, url);
  assert.ok(asset.startsWith(root + path.sep) && fs.statSync(asset).isFile(), `missing trust demo resource ${url}`);
}
const siteRoot = path.dirname(root);
const publicFiles = ["index.html", "demo/index.html", "demo/trust.html", "demo/verify.html"];
for (const page of ["index.html", "demo/verify.html"]) {
  const fullPath = path.join(siteRoot, page);
  const contents = fs.readFileSync(fullPath, "utf8");
  for (const [, url] of contents.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    if (url.startsWith("https://") || url.startsWith("#")) continue;
    const [resource, anchor] = url.split("#");
    const target = path.resolve(path.dirname(fullPath), resource);
    assert.ok(
      (target === siteRoot || target.startsWith(siteRoot + path.sep)) && fs.existsSync(target),
      `missing ${page} link ${url}`,
    );
    assert.ok(
      target === siteRoot || target === path.join(siteRoot, "index.html") || target.startsWith(root + path.sep),
    );
    if (anchor) assert.ok(fs.readFileSync(target, "utf8").includes(`id="${anchor}"`), `missing anchor ${url}`);
  }
}
console.log(JSON.stringify({ status: "PASS", publicFiles, relativeAssets: assets, initialAssetBytes: bytes }));
