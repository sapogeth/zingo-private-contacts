const assert = require("node:assert/strict");
const http = require("node:http");
const { once } = require("node:events");
const { test } = require("node:test");
const { createRegistry, createPaymentGuard, readRegistry } = require("../../public/privateContacts");
const { A, B, C, rows, rpcReply } = require("./fixtures");

const clock = 1_800_000_000_000;
function controlledRegistry(load) {
  let now = clock;
  let refresh;
  const registry = createRegistry({
    load,
    now: () => now,
    validateAddress: async (address) => [A, B, C].includes(address),
    schedule: (tick) => {
      refresh = tick;
    },
    cancel: () => {
      refresh = undefined;
    },
  });
  return {
    registry,
    tick: async () => {
      now += 60_000;
      await refresh();
    },
    advance: (ms) => {
      now += ms;
    },
  };
}

test("test resolver sees identical POSTs for five inputs over cold start, refresh and failure", async (t) => {
  const trace = [];
  let reply;
  const server = http.createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    trace.push({
      destination: req.headers.host,
      method: req.method,
      url: req.url,
      contentType: req.headers["content-type"],
      body,
    });
    if (!reply) return res.writeHead(503).end();
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(reply));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/testnet`;
  let baseline;
  for (const [label, inputs, expected] of [
    ["idle", [], []],
    ["alice", ["alice"], [A]],
    ["bob", ["bob"], [C]],
    ["unknown", ["missing"], [undefined]],
    ["contact recheck", ["alice", "alice"], [A, A]],
  ]) {
    trace.length = 0;
    const { registry, tick } = controlledRegistry((signal) => readRegistry(url, signal));
    reply = rpcReply(rows());
    const starting = registry.start();
    if (inputs.length) assert.deepEqual(registry.lookup(inputs[0]), { ok: false, reason: "waiting" });
    await starting;
    const guard = createPaymentGuard({
      registry,
      bindings: { get: () => A },
      propose: async () => 10_000,
      clear: async () => {},
      id: () => "fixture-review",
    });
    const recheck = () => guard.review("test:fixture", [{ name: "alice", address: A, amount: 250_000 }]);
    if (label === "contact recheck") assert.equal((await recheck()).ok, true);
    assert.deepEqual(
      inputs.map((name) => registry.lookup(name).address),
      expected,
    );
    await tick();
    if (label === "contact recheck") assert.equal((await recheck()).ok, true);
    assert.deepEqual(
      inputs.map((name) => registry.lookup(name).address),
      expected,
    );
    reply = undefined;
    await tick();
    for (const name of inputs) assert.equal(registry.lookup(name).reason, "network");
    if (label === "contact recheck") assert.equal((await recheck()).status.kind, "network");
    registry.stop();
    assert.equal(trace.length, 3, label);
    if (baseline) assert.deepEqual(trace, baseline, label);
    else baseline = [...trace];
  }
  // Positive control: use the same HTTP observation with a deliberately named
  // request of the old client's shape. The two traces must differ.
  trace.length = 0;
  for (const query of ["alice", "bob"]) {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "resolve", params: { query } }),
    });
  }
  assert.notDeepEqual(trace[0], trace[1]);
  t.diagnostic(JSON.stringify({ scheduledTrace: baseline, positiveControl: trace, runs: 5 }));
});

test("partial, empty-with-total, wrong-network, format and timeout failures invalidate the snapshot", async () => {
  for (const reply of [
    rpcReply(rows(), 3),
    rpcReply([], 2),
    rpcReply([{ ...rows()[0], address: "t1mainnet" }]),
    rpcReply([{ ...rows()[0], expires_at: "unexpected" }]),
    rpcReply([rows()[0], rows()[0]]),
  ]) {
    let response = rpcReply(rows());
    const { registry, tick } = controlledRegistry((signal) =>
      readRegistry("https://fixture.invalid", signal, async () => new Response(JSON.stringify(response))),
    );
    await registry.start();
    assert.equal(registry.lookup("alice").address, A);
    response = reply;
    await tick();
    assert.deepEqual(registry.lookup("alice"), { ok: false, reason: "incomplete" });
    registry.stop();
  }
  let timeout = false;
  const { registry, tick, advance } = controlledRegistry((signal) => {
    if (timeout) throw new DOMException("deadline", "TimeoutError");
    return readRegistry("https://fixture.invalid", signal, async () => new Response(JSON.stringify(rpcReply(rows()))));
  });
  await registry.start();
  advance(120_000);
  assert.equal(registry.lookup("alice").reason, "stale");
  timeout = true;
  await tick();
  assert.equal(registry.lookup("alice").reason, "network");
  registry.stop();
  assert.equal(registry.lookup("alice").reason, "disabled");
});

test("the HTTP transport aborts a pending response without retrying", async (t) => {
  let requests = 0;
  let received;
  const bodyStarted = new Promise((resolve) => {
    received = resolve;
  });
  const server = http.createServer((_req, res) => {
    requests++;
    res.writeHead(200, { "Content-Type": "application/json" });
    res.write("{");
    received();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const url = `http://127.0.0.1:${server.address().port}/testnet`;
  const signal = new AbortController();
  const request = readRegistry(url, signal.signal);
  await bodyStarted;
  signal.abort();
  await assert.rejects(request, { name: "AbortError" });
  assert.equal(requests, 1);
});

test("closing or switching transport discards an older in-flight response", async () => {
  let finishOld;
  let calls = 0;
  const { registry } = controlledRegistry(() => {
    if (++calls === 1)
      return new Promise((resolve) => {
        finishOld = resolve;
      });
    return { entries: new Map([["alice", { address: B, expiresAt: clock + 100_000 }]]) };
  });
  const first = registry.start();
  await registry.start();
  finishOld({ entries: new Map([["alice", { address: A, expiresAt: clock + 100_000 }]]) });
  await first;
  assert.equal(registry.lookup("alice").address, B);
  registry.stop();
  assert.equal(registry.lookup("alice").reason, "disabled");
  assert.equal(calls, 2);
});

test("payment guard binds outputs, blocks changed or unavailable names and consumes review once", async () => {
  let live = { ok: true, address: A, revision: 1 };
  let id = 0;
  const records = new Map();
  const proposed = [];
  const confirmed = [];
  let authorizing = () => true;
  let currentWallet = "test:one";
  const makeGuard = () =>
    createPaymentGuard({
      registry: { lookup: () => live },
      bindings: {
        get: (wallet, name) => records.get(`${wallet}:${name}`),
        set: (wallet, name, address) => records.set(`${wallet}:${name}`, address),
      },
      propose: async (payload) => {
        proposed.push(JSON.parse(payload));
        return 10_000;
      },
      clear: async () => {},
      confirm: async (payload) => {
        confirmed.push(JSON.parse(payload));
        return "dry-run";
      },
      authorize: () => authorizing(),
      id: () => String(++id),
      now: () => clock,
    });
  let guard = makeGuard();
  const valid = async (address) => [A, B, C].includes(address);
  const outputs = (address, amount = 250_000) => [{ name: "alice", address, amount, memo: "fixture" }];
  const review = (address) => guard.review(currentWallet, outputs(address));
  const execute = (token, address, amount) =>
    guard.execute(currentWallet, token, outputs(address, amount), () => currentWallet === "test:one");
  assert.equal((await review(A)).status.kind, "unverified");
  assert.equal(await guard.verify(currentWallet, "alice", C, valid), false);
  assert.equal(proposed.length, 0);
  assert.equal(await guard.verify(currentWallet, "alice", A, valid), true);
  guard = makeGuard(); // recreate the guard with the same storage
  assert.equal(guard.inspect(currentWallet, "alice", A).kind, "matches");
  assert.equal(guard.inspect("test:two", "alice", A).kind, "unverified");
  assert.equal(guard.inspect("main:one", "alice", A).kind, "unverified");
  const original = await review(A);
  assert.equal(original.ok, true);
  live = { ok: true, address: B, revision: 2 };
  await assert.rejects(execute(original.token, A), /stale-review/);
  const previous = proposed.length;
  for (const address of [A, B]) {
    const blocked = await review(address);
    assert.equal(blocked.status.kind, "changed");
    assert.equal(blocked.status.previous, A);
  }
  guard.invalidate(); // cancel the changed-address dialog
  assert.equal(records.get("test:one:alice"), A);
  assert.equal(proposed.length, previous);
  assert.deepEqual(confirmed, []);
  for (const reason of ["not-found", "expired", "network", "disabled", "stale", "incomplete"]) {
    live = { ok: false, reason };
    assert.equal((await review(A)).status.kind, reason);
  }
  live = { ok: true, address: B, revision: 3 };
  assert.equal(await guard.verify(currentWallet, "alice", A, valid), false);
  assert.equal(await guard.verify(currentWallet, "alice", B, valid), true);
  assert.equal((await review(A)).status.kind, "recipient-changed");
  const mismatched = await review(B);
  await assert.rejects(execute(mismatched.token, B, 250_001), /stale-review/);
  const cancelled = await review(B);
  guard.invalidate();
  await assert.rejects(execute(cancelled.token, B), /stale-review/);
  const switched = await review(B);
  currentWallet = "test:two";
  await assert.rejects(execute(switched.token, B), /stale-review/);
  currentWallet = "test:one";
  const inPrompt = await review(B);
  authorizing = () => {
    live = { ok: false, reason: "network" };
    return true;
  };
  await assert.rejects(execute(inPrompt.token, B), /stale-review/);
  assert.deepEqual(confirmed, []);
  authorizing = () => true;
  live = { ok: true, address: B, revision: 4 };
  const fresh = await review(B);
  const spent = await Promise.allSettled([execute(fresh.token, B), execute(fresh.token, B)]);
  assert.deepEqual(
    spent.map((result) => result.status),
    ["fulfilled", "rejected"],
  );
  assert.deepEqual(confirmed, [[{ address: B, amount: 250_000, memo: "fixture" }]]);
});

test("500, 501 and 10,000 rows use the same name-independent page protocol", async () => {
  const { collectRegistry } = require("../../public/privateContacts");
  for (const [count, calls] of [
    [500, 1],
    [501, 4],
    [10_000, 40],
  ]) {
    const records = Array.from({ length: count }, (_, i) => ({ ...rows()[0], name: `test${i}` }));
    const offsets = [];
    const result = await collectRegistry(async (offset) => {
      offsets.push(offset);
      return JSON.stringify(rpcReply(records.slice(offset, offset + 500), count, offset));
    }, AbortSignal.timeout(5_000));
    assert.equal(result.entries.size, count);
    assert.equal(result.requests, calls);
    if (count === 501) assert.deepEqual(offsets, [0, 500, 500, 0]);
  }
});

test("pagination refuses truncation, duplicate pages and observed churn with the same total", async () => {
  const { collectRegistry } = require("../../public/privateContacts");
  const records = Array.from({ length: 501 }, (_, i) => ({ ...rows()[0], name: `test${i}` }));
  for (const failure of ["truncated", "duplicate", "move", "count", "oversize"]) {
    let calls = 0;
    await assert.rejects(
      collectRegistry(async (offset) => {
        calls++;
        const page = records.slice(offset, offset + 500);
        let total = records.length;
        if (failure === "truncated" && offset) page.pop();
        if (failure === "duplicate" && offset) page[0] = records[0];
        if (failure === "move" && calls === 4) page[0] = { ...page[0], address: B };
        if (failure === "count" && offset) total++;
        if (failure === "oversize") total = 10_001;
        return JSON.stringify(rpcReply(page, total, offset));
      }, AbortSignal.timeout(5_000)),
      /incomplete/,
      failure,
    );
  }
});

test("offline recovery cannot resurrect a review; an unobserved A-B-A has no identity claim", async () => {
  let answer = rows();
  const { registry, tick } = controlledRegistry((signal) =>
    readRegistry("https://fixture.invalid", signal, async () => {
      if (!answer) return new Response(null, { status: 503 });
      return new Response(JSON.stringify(rpcReply(answer)));
    }),
  );
  await registry.start();
  const first = registry.lookup("alice");
  answer = rows(B);
  answer = rows(A); // Neither transition was observed by the registry client.
  await tick();
  assert.equal(registry.lookup("alice").revision, first.revision);
  answer = undefined;
  await tick();
  assert.equal(registry.lookup("alice").reason, "network");
  answer = rows(A);
  await tick();
  assert.notEqual(registry.lookup("alice").revision, first.revision);
  registry.stop();
});

test("a second renderer cannot cancel or execute the first renderer's review token", async () => {
  const calls = [];
  const guard = createPaymentGuard({
    registry: { lookup: () => ({ ok: true, address: A, revision: 1 }) },
    bindings: { get: () => A },
    propose: async () => 10_000,
    clear: async () => {},
    authorize: async () => true,
    confirm: async (payload) => calls.push(JSON.parse(payload)),
    id: () => "review",
  });
  const outputs = [{ name: "alice", address: A, amount: 250_000 }];
  const approved = await guard.review("wallet", outputs, 10);
  guard.cancel(approved.token, 11);
  await assert.rejects(
    guard.execute("wallet", approved.token, outputs, () => true, 11),
    /stale-review/,
  );
  assert.equal(calls.length, 0);
  await guard.execute("wallet", approved.token, outputs, () => true, 10);
  assert.deepEqual(calls, [[{ address: A, amount: 250_000 }]]);
});

test("a changed memo or proposal fee cannot reach the native executor", async () => {
  let fee = 10_000;
  let executions = 0;
  let releases = 0;
  const guard = createPaymentGuard({
    registry: { lookup: () => ({ ok: true, address: A, revision: 1 }) },
    bindings: { get: () => A },
    propose: async () => fee,
    clear: async () => {
      releases++;
    },
    confirm: async () => {
      executions++;
    },
    authorize: async () => true,
    id: () => "review",
  });
  const outputs = [{ name: "alice", address: A, amount: 250_000, memo: "monthly invoice" }];
  const first = await guard.review("test:wallet", outputs, 1);
  await assert.rejects(
    guard.execute("test:wallet", first.token, [{ ...outputs[0], memo: "different invoice" }], () => true, 1),
    /stale-review/,
  );
  const second = await guard.review("test:wallet", outputs, 1);
  fee++;
  await assert.rejects(
    guard.execute("test:wallet", second.token, outputs, () => true, 1),
    /stale-review/,
  );
  assert.equal(releases, 3);
  assert.equal(executions, 0);
});

test("decoder work is reused only across valid snapshots and registration expiry remains enforced", async () => {
  const addresses = [];
  let values = new Map([
    ["alice", { address: A, expiresAt: clock + 50_000 }],
    ["alias", { address: A, expiresAt: Infinity }],
  ]);
  let reject = false;
  let tick;
  let now = clock;
  const registry = createRegistry({
    load: async () => {
      if (reject) throw new Error("network");
      return { entries: values };
    },
    validateAddress: async (address) => {
      addresses.push(address);
      return true;
    },
    now: () => now,
    schedule: (refresh) => {
      tick = refresh;
    },
    cancel: () => {},
  });
  await registry.start();
  assert.deepEqual(addresses, [A]);
  now += 60_000;
  await tick();
  assert.equal(registry.lookup("alice").reason, "expired");
  assert.equal(registry.lookup("alias").address, A);
  assert.deepEqual(addresses, [A]);
  values = new Map([["alice", { address: B, expiresAt: Infinity }], ...values.entries()].reverse());
  await tick();
  assert.deepEqual(addresses, [A, B]);
  reject = true;
  await tick();
  assert.equal(registry.lookup("alice").reason, "network");
  reject = false;
  await tick();
  assert.deepEqual(addresses, [A, B, A, B]);
  registry.stop();
});
