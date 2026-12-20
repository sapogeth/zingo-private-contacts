// A lazy local script also works from file://, where browsers block fetch.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "../..");
const wasm = fs.readFileSync(path.join(root, "verifier/target/wasm32-unknown-unknown/release/contact_verifier.wasm"));
assert.deepEqual(WebAssembly.Module.imports(new WebAssembly.Module(wasm)), []);
const read = (name) => fs.readFileSync(path.join(root, "demo/examples", name), "utf8");
const data = {
  wasm: wasm.toString("base64"),
  ...JSON.parse(read("keys.json")),
  valid: read("alice.zcontact"),
  expired: read("expired.zcontact"),
};
fs.writeFileSync(path.join(root, "demo/assets/verifier.js"), "window.contactBundle = " + JSON.stringify(data) + ";\n");
