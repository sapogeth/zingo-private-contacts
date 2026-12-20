const fs = require("node:fs");
const assert = require("node:assert/strict");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const { tmpdir } = require("node:os");
const { cli } = require("./business-scenario");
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
for (const [file, expired] of [
  ["alice", false],
  ["expired", true],
]) {
  const text = execFileSync(cli, ["verify", data.publicKey, path.join(root, "demo/examples/" + file + ".zcontact")]);
  const verified = JSON.parse(text);
  assert.equal(verified.expiresAt <= 1797768000, expired);
  assert.ok(verified.issuedAt <= 1797768000);
}
const tmp = fs.mkdtempSync(path.join(tmpdir(), "contact-parity-"));
try {
  const file = path.join(tmp, "negative.zcontact");
  const incomplete = JSON.parse(data.valid);
  delete incomplete.signature;
  for (const [payload, key, wasmResult, nativeError] of [
    [data.valid, "", 0, "Malformed"],
    [data.valid, data.otherPublicKey, 2, "WrongKey"],
    [data.valid.replace('"alice"', '"bob"'), data.publicKey, 3, "InvalidSignature"],
    [data.valid.replace('"test"', '"main"'), data.publicKey, 0, "WrongNetwork"],
    [data.valid.replace('"bonsai"', '"unknown"'), data.publicKey, 0, "Algorithm"],
    [data.valid.replace('"0.4.0"', '"0.4.1"'), data.publicKey, 0, "Algorithm"],
    [JSON.stringify(incomplete), data.publicKey, 0, "Malformed"],
    [data.valid.replace("{", '{"name":"alice",'), data.publicKey, 0, "Malformed"],
    ["{", data.publicKey, 0, "Malformed"],
    [" ".repeat(18001), data.publicKey, 0, "Oversized"],
  ]) {
    assert.equal(run(payload, key), wasmResult, nativeError);
    fs.writeFileSync(file, payload);
    const result = spawnSync(cli, ["verify", key, file], { encoding: "utf8" });
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stderr.trim(), "Contact key command failed: " + nativeError);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log("PASS  WASM and native CLI agree on 2 signed and 10 rejected examples. Expiry is checked separately.");
