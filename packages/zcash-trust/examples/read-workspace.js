"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createSqliteReplayStore } = require("@stvor/zcash-trust/sqlite-replay");
const { createBonsaiDeviceVerifier } = require("@stvor/zcash-trust");
const { startWorkspace } = require("./protected-workspace");

async function run() {
  const fixture = require("./device-bonsai.json");
  const bonsaiDevice = await createBonsaiDeviceVerifier(fs.readFileSync(path.join(__dirname, "device-verifier.wasm")));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zpc-workspace-"));
  let store, server;
  const database = path.join(dir, "access.sqlite");
  const launch = async () => {
    store = createSqliteReplayStore(database);
    server = await startWorkspace({
      kind: "device-access",
      algorithm: "bonsai",
      bonsaiDevice,
      now: fixture.now,
      key: fixture.key,
      expected: fixture.expected,
      replayStore: store,
    });
  };
  const request = async (raw) => {
    const response = await fetch(server.url, { method: "POST", body: raw });
    return { status: response.status, body: await response.json() };
  };
  try {
    await launch();
    const contact = await request(fs.readFileSync(path.join(__dirname, "alice.zcontact"), "utf8"));
    assert.equal(contact.status, 403);
    assert.equal(Object.hasOwn(contact.body, "data"), false);
    const calls = await Promise.all(Array.from({ length: 8 }, () => request(fixture.raw)));
    const accepted = calls.filter((row) => row.status === 200);
    assert.equal(accepted.length, 1);
    assert.deepEqual(accepted[0].body.data, ["sensor-demo-01"]);
    const blocked = calls.filter((row) => row.status === 403);
    assert.equal(blocked.length, 7);
    assert.ok(blocked.every((row) => row.body.reasonCodes.includes("replay") && !Object.hasOwn(row.body, "data")));
    await server.close();
    store.close();
    server = store = undefined;
    await launch();
    const afterRestart = await request(fixture.raw);
    assert.equal(afterRestart.status, 403);
    console.log(
      JSON.stringify({
        environment: "loopback, synthetic workspace",
        algorithm: "bonsai",
        crossConsumer: contact.status,
        protectedReads: accepted[0].body.readNumber,
        concurrentRequestsBlocked: blocked.length,
        afterDatabaseReopen: afterRestart.status,
      }),
    );
  } finally {
    await server?.close();
    store?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
