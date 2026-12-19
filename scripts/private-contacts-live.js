// Read the public testnet snapshot once. Keep every registry row off stdout.
const assert = require("node:assert/strict");
const { performance } = require("node:perf_hooks");
const { readRegistry, collectRegistry, TESTNET_ENDPOINT } = require("../public/privateContacts");

(async () => {
  const started = performance.now();
  const throughNym = process.argv.includes("--nym");
  const nativeDecoder = throughNym || process.argv.includes("--native");
  const native = nativeDecoder ? require("../src/native.node") : undefined;
  let snapshot;
  try {
    snapshot = throughNym
      ? await collectRegistry((offset) => native.zns_nym_page(offset), AbortSignal.timeout(180_000))
      : await readRegistry(TESTNET_ENDPOINT, AbortSignal.timeout(10_000));
  } finally {
    if (throughNym) native.stop_zns_nym();
  }
  const { entries, bytes, requests } = snapshot;
  const active = [...entries].filter(([, entry]) => entry.expiresAt > Date.now());
  const first = active[0];
  const second = active.find(([, entry]) => entry.address !== first?.[1].address);
  if (!first || !second) {
    console.log(
      JSON.stringify({
        status: "BLOCKED",
        reason: "fewer than two distinct active addresses",
        rows: entries.size,
        bytes,
      }),
    );
    process.exitCode = 2;
    return;
  }
  assert.notEqual(entries.get(first[0]).address, entries.get(second[0]).address);
  if (nativeDecoder) {
    for (const { address } of entries.values()) {
      const parsed = JSON.parse(await native.parse_address(address));
      assert.equal(parsed.status, "success", "registry address rejected by the native decoder");
      assert.equal(parsed.chain_name, "test", "registry address has the wrong network");
    }
  }
  console.log(
    JSON.stringify({
      status: "PASS",
      rows: entries.size,
      responseBodyBytes: bytes,
      requests,
      transport: throughNym ? "nym" : "direct",
      distinctLocalResults: 2,
      nativeDecoder,
      elapsedMs: Math.round(performance.now() - started),
    }),
  );
})().catch((error) => {
  console.error(
    JSON.stringify({
      status: "BLOCKED",
      reason: error.cause?.code ?? error.message,
      transport: process.argv.includes("--nym") ? "nym" : "direct",
    }),
  );
  process.exitCode = 2;
});
