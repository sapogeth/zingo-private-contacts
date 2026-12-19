// App-owned integration test. Use the sandboxed preload over trusted IPC.
// No DOM operations, native signing or transaction broadcast.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { A, B, C } = require("./fixtures");

async function waitFor(read, accept) {
  for (let i = 0; i < 100; i++) {
    const value = await read();
    if (accept(value)) return value;
    await delay(250);
  }
  throw new Error("Timed out waiting for an expected demo state");
}

module.exports = async function smoke(contents, root, walletIsOpen) {
  const invoke = (channel, ...args) =>
    contents.executeJavaScript(`window.electronAPI.ipcRenderer.invoke(...${JSON.stringify([channel, ...args])})`);
  const lookup = (name) => invoke("zns:resolve", name, "test");
  const outputs = (address) => [{ name: "alice", address, amount: 250_000 }];
  const review = (address) => invoke("zns:review", "test", outputs(address));
  const execute = (token, address) => invoke("zns:execute", "test", token, outputs(address));
  const statePath = path.join(root, "registry-state");

  await waitFor(walletIsOpen, Boolean);
  assert.equal((await lookup("alice")).reason, "disabled");
  fs.writeFileSync(statePath, "A\n");
  await invoke("mixnet:disable");
  await waitFor(
    () => lookup("alice"),
    (result) => result.address === A,
  );
  assert.equal((await lookup("bob")).address, C);
  assert.equal((await lookup("unknown")).reason, "not-found");
  const initial = await review(A);
  const startupBinding = initial.ok ? "A" : initial.status.previous === B ? "B" : "none";
  const save = (independent, status) =>
    invoke("zns:verify", "test", "alice", independent, status.current, status.revision);
  if (!initial.ok) {
    assert.equal(initial.status.kind, startupBinding === "B" ? "changed" : "unverified");
    assert.equal(await save(A, initial.status), true);
  }

  // Open a review before changing the resolver. Confirm only after the next
  // scheduled refresh has observed B.
  const original = initial.ok ? initial : await review(A);
  assert.equal(original.ok, true);
  fs.writeFileSync(statePath, "B\n");
  await waitFor(
    () => lookup("alice"),
    (result) => result.address === B,
  );
  await assert.rejects(execute(original.token, A), /stale-review/);
  for (const address of [A, B]) {
    const stopped = await review(address);
    assert.equal(stopped.status.kind, "changed");
    assert.equal(stopped.status.previous, A);
    assert.equal(stopped.status.current, B);
    await invoke("zns:cancel");
  }

  const changed = await review(B);
  assert.equal(await save(C, changed.status), false);
  assert.equal(await save(B, changed.status), true);
  const fresh = await review(B);
  assert.equal(fresh.ok, true);
  const spent = await Promise.allSettled([execute(fresh.token, B), execute(fresh.token, B)]);
  assert.equal(spent.filter((item) => item.status === "fulfilled").length, 1);
  const dryRun = JSON.parse(spent.find((item) => item.status === "fulfilled").value);
  assert.deepEqual(dryRun, { dryRun: true, count: 1, proposals: 3, outputs: [{ address: B, amount: 250_000 }] });
  fs.writeFileSync(statePath, "offline\n");
  await waitFor(
    () => lookup("alice"),
    (result) => result.reason === "network",
  );
  assert.equal((await review(B)).status.kind, "network");

  return {
    status: "PASS",
    distinctLocalResults: 2,
    startupBinding,
    staleReviewRejected: true,
    proposals: dryRun.proposals,
    dryRunExecutorCalls: dryRun.count,
    amountZats: dryRun.outputs[0].amount,
    offlineBlocked: true,
  };
};
