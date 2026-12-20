const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../../demo");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((hit) => hit[1]);
assert.equal(ids.length, new Set(ids).size, "duplicate HTML ids");
let assets = 0;
let bytes = Buffer.byteLength(html);

for (const [, attribute, url] of html.matchAll(/\b(href|src)="([^"]+)"/g)) {
  if (url.startsWith("#")) {
    assert.ok(ids.includes(url.slice(1)), `missing anchor ${url}`);
    continue;
  }
  if (url.startsWith("https://")) {
    assert.equal(attribute, "href", "active remote asset");
    assert.ok(url.startsWith("https://github.com/sapogeth/zingo-private-contacts"), "unexpected outbound link");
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
console.log(JSON.stringify({ status: "PASS", relativeAssets: assets, initialAssetBytes: bytes }));
