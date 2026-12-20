const { test } = require("node:test");
const assert = require("node:assert/strict");
const { inspect } = require("./doctor");
const probe = (cmd) => ({ ok: cmd !== "rustup", text: cmd === "node" ? "v20.9.0" : "1.22.22" });
test("desktop diagnoses unsupported Node and treats WASM as optional", () => {
  const rows = inspect("desktop", "darwin", "arm64", probe, 15);
  assert.equal(rows.find((r) => r.check.startsWith("node ")).status, "BLOCKED");
  assert.equal(rows.find((r) => r.check.startsWith("rustup ")).status, "OPTIONAL");
});
test("verifier requires its Rust target and omits desktop checks", () => {
  const rows = inspect("verifier", "linux", "x64", probe, 15);
  assert.equal(rows.find((r) => r.check.startsWith("rustup ")).status, "BLOCKED");
  assert.ok(!rows.some((r) => r.check.startsWith("node ")));
});
