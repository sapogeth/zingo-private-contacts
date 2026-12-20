const fs = require("node:fs");
const assert = require("node:assert/strict");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "../..");
const read = (name) => fs.readFileSync(path.join(root, "demo", name), "utf8");
const data = JSON.parse(
  read("assets/verifier.js")
    .trim()
    .replace(/^window.contactBundle = /, "")
    .slice(0, -1),
);
const binary = new WebAssembly.Module(Buffer.from(data.wasm, "base64"));
assert.deepEqual(WebAssembly.Module.imports(binary), []);
assert.deepEqual(
  WebAssembly.Module.exports(binary)
    .filter((e) => e.kind === "function")
    .map((e) => e.name)
    .sort(),
  ["input", "verify"],
);
const { input, verify, memory } = new WebAssembly.Instance(binary).exports;
const run = (text, key = data.publicKey) => {
  const bytes = Buffer.from(text);
  const target = new Uint8Array(memory.buffer, input(), 18080);
  target.fill(0, 0, 80);
  target.set(Buffer.from(key));
  if (bytes.length <= 18000) target.set(bytes, 80);
  return verify(bytes.length);
};
const keys = JSON.parse(read("examples/keys.json"));
assert.equal(keys.publicKey, data.publicKey);
assert.equal(keys.otherPublicKey, data.otherPublicKey);
assert.equal(data.valid, read("examples/alice.zcontact"));
assert.equal(data.expired, read("examples/expired.zcontact"));
assert.equal(run(data.valid), 1);
assert.equal(run(data.expired), 1);
assert.equal(run(data.valid, data.otherPublicKey), 2);
assert.equal(run(data.valid.replace('"alice"', '"bob"')), 3);
assert.equal(run(data.valid.replace("{", '{"name":"alice",')), 0);
assert.equal(run(" ".repeat(18001)), 0);
assert.equal(run(data.valid.replace('"test"', '"main"')), 0);
for (const [file, expired] of [
  ["alice", false],
  ["expired", true],
]) {
  const text = execFileSync(require("./business-scenario").cli, [
    "verify",
    data.publicKey,
    path.join(root, "demo/examples/" + file + ".zcontact"),
  ]);
  const verified = JSON.parse(text);
  assert.equal(verified.expiresAt <= 1797768000, expired);
  assert.ok(verified.issuedAt <= 1797768000);
}
const tmp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "contact-parity-"));
try {
  const file = path.join(tmp, "negative.zcontact");
  for (const [payload, key] of [
    [data.valid, ""],
    [data.valid, data.otherPublicKey],
    [data.valid.replace('"alice"', '"bob"'), data.publicKey],
    [data.valid.replace('"test"', '"main"'), data.publicKey],
    ["{", data.publicKey],
    [" ".repeat(18001), data.publicKey],
  ]) {
    assert.notEqual(run(payload, key), 1);
    fs.writeFileSync(file, payload);
    const result = require("node:child_process").spawnSync(require("./business-scenario").cli, ["verify", key, file], {
      encoding: "utf8",
    });
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /Contact key command failed/);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log("PASS  Local WASM and native CLI agree on signed examples. Expiry is checked separately.");
