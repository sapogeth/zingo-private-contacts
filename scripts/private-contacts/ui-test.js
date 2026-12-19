// Runs the production renderer in the real sandboxed Electron app.
// Playwright is an optional test-only dependency, loaded from NODE_PATH.
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const { once } = require("node:events");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { _electron } = require("playwright");
const { A, B, C } = require("./fixtures");
const { prepare, fixture } = require("./demo");

const project = path.resolve(__dirname, "../..");
const build = path.join(project, "build");
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
};
const visible = (locator) => locator.waitFor({ state: "visible" });
const hidden = (locator) => locator.waitFor({ state: "hidden" });

async function appWindow(app, matches) {
  for (let attempt = 0; attempt < 160; attempt++) {
    const page = app.windows().find((candidate) => matches(candidate.url()));
    if (page) {
      await page.waitForFunction(() => !!window.electronAPI?.ipcRenderer);
      return page;
    }
    await delay(250);
  }
  throw new Error("Expected sandboxed wallet window did not open");
}

const walletUrl = (url) => url.startsWith("http://localhost:3000/") && !url.includes("/private-contacts-second");

async function run() {
  const quickSend = process.argv.includes("--quick-send");
  const liveRegistry = process.argv.includes("--live-registry");
  const root = prepare();
  const state = path.join(root, "registry-state");
  const resolver = liveRegistry ? undefined : fixture(root);
  if (resolver) await once(resolver, "listening");
  const assets = http.createServer((req, res) => {
    const pathname = new URL(req.url, "http://localhost:3000").pathname;
    if (pathname === "/private-contacts-second") {
      res.writeHead(200, { "Content-Type": "text/html" });
      return res.end("<!doctype html><title>Second test window</title>");
    }
    const file = path.resolve(build, `.${pathname === "/" ? "/index.html" : pathname}`);
    if (!file.startsWith(build + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      return res.writeHead(404).end();
    }
    res.setHeader("Content-Type", mime[path.extname(file)] ?? "application/octet-stream");
    fs.createReadStream(file).pipe(res);
  });
  let app;
  try {
    assets.listen(3000, "127.0.0.1");
    await once(assets, "listening");
    const env = {
      ...process.env,
      ZINGO_PRIVATE_CONTACTS_DEMO_DIR: root,
      ZINGO_PRIVATE_CONTACTS_FIXTURE: liveRegistry ? "0" : "1",
      ZINGO_PRIVATE_CONTACTS_UI_TEST: "1",
    };
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.ZINGO_PRIVATE_CONTACTS_SMOKE;
    const launch = () => _electron.launch({ executablePath: require("electron"), args: ["."], cwd: project, env });
    app = await launch();
    const page = await appWindow(app, walletUrl);
    page.setDefaultTimeout(35_000);
    app.process().stderr.on("data", (chunk) => {
      if (process.env.ZINGO_PRIVATE_CONTACTS_UI_DEBUG) process.stderr.write(chunk);
    });
    page.on("pageerror", (error) => console.error("Electron renderer:", error.message));
    page.on("console", (event) => {
      if (process.env.ZINGO_PRIVATE_CONTACTS_UI_DEBUG && event.type() === "error") console.error(event.text());
    });
    assert.deepEqual(
      await app.evaluate(({ BrowserWindow }) => {
        const wallet = BrowserWindow.getAllWindows().find((window) =>
          window.webContents.getURL().startsWith("http://localhost:3000/"),
        );
        wallet.setSize(1150, 600);
        const prefs = wallet.webContents.getLastWebPreferences();
        return [prefs.sandbox, prefs.contextIsolation, prefs.nodeIntegration];
      }),
      [true, true, false],
    );
    const invoke = (window, channel, ...args) =>
      window.evaluate(
        ([method, parameters]) => window.electronAPI.ipcRenderer.invoke(method, ...parameters),
        [channel, args],
      );
    const rpc = (...args) => invoke(page, ...args);
    if (liveRegistry) {
      const probe = () => rpc("zns:resolve", "privatecontactsintegrationprobe", "test");
      let response;
      for (let attempt = 0; attempt < 180; attempt++) {
        response = await probe();
        if (response.ok || response.reason === "not-found") break;
        await delay(500);
      }
      assert.ok(response?.ok || response?.reason === "not-found", "Live Nym snapshot did not arrive");
      assert.notEqual((await rpc("mixnet:get-status")).mode, "switched_off");
      await rpc("mixnet:disable");
      assert.equal((await probe()).reason, "disabled");
      console.log(JSON.stringify({ status: "PASS", liveNymWalletSnapshot: true, lookupAfterNymOff: "disabled" }));
      return;
    }
    let executorCalls = 0;
    app.process().stdout.on("data", (chunk) => {
      if (process.env.ZINGO_PRIVATE_CONTACTS_UI_DEBUG) process.stdout.write(chunk);
      for (const hit of String(chunk).matchAll(/executor calls: (\d+)/g)) {
        executorCalls = Number(hit[1]);
      }
    });
    const waitForLookup = async (accept, call = rpc) => {
      for (let attempt = 0; attempt < 120; attempt++) {
        const answer = await call("zns:resolve", "alice", "test");
        if (accept(answer)) return;
        await delay(250);
      }
      throw new Error("The shared fixture did not publish the expected address");
    };
    await waitForLookup((result) => result.address === A);
    const original = await rpc("mixnet:get-status");
    assert.notEqual(original.mode, "switched_off");
    assert.equal(original.localFixture, true);
    if (quickSend) {
      await page.getByRole("link", { name: "Dashboard", exact: true }).click();
      await page.getByRole("button", { name: "Customize Dashboard" }).click();
      const customize = page.getByRole("dialog", { name: "Customize Dashboard" });
      await customize.getByRole("button", { name: /^Quick Send/ }).click();
      await page.keyboard.press("Escape");
    } else {
      await page.getByRole("link", { name: "Send", exact: true }).click();
    }
    const to = page.getByRole("textbox", { name: quickSend ? "Zcash address" : "Recipient address", exact: true });
    const review = page.getByRole("button", { name: "Review & send", exact: true });
    await to.fill("alice.zec");
    await page.getByRole("button", { name: "Pay alice.zec", exact: true }).click();
    const amount = quickSend
      ? page.getByRole("textbox", { name: "ZEC amount", exact: true })
      : page.getByRole("spinbutton", { name: "Amount", exact: true });
    await amount.fill("0.0025");
    await review.press("Space");
    const first = page.getByRole("dialog", { name: "Not verified" });
    await visible(first);
    await first.getByRole("button", { name: "Verify address separately" }).click();
    const independent = page.getByRole("textbox", { name: "Independent address" });
    assert.equal(await independent.inputValue(), "");
    assert.equal(await independent.evaluate((input) => input === document.activeElement), true);
    await independent.fill(A);
    await first.getByRole("button", { name: "Save verification" }).click();
    await hidden(first);
    await review.press("Space");
    const confirmation = page.getByRole("dialog", { name: "Confirm Transaction" });
    const confirm = confirmation.getByRole("button", { name: "Confirm & send", exact: true });
    await visible(confirm);
    await visible(confirmation.getByText("Address matches your saved verification"));
    assert.equal(executorCalls, 0);
    console.log("Initial reviewed payment is visible");
    fs.writeFileSync(state, "B\n");
    await waitForLookup((result) => result.address === B);
    console.log("The running wallet has observed B");
    await confirm.press("Space");
    console.log("Submitted stale review from the UI");
    await visible(page.getByText("The payment review expired. Review the payment again."));
    assert.equal(executorCalls, 0);
    await page.getByRole("button", { name: "Back to Send" }).click();
    await review.press("Space");
    const moved = page.getByRole("dialog", { name: "This Zcash Name points to a new address" });
    await visible(moved.getByText(A, { exact: true }));
    await visible(moved.getByText(B, { exact: true }));
    console.log("Changed-address dialog is visible");
    assert.equal(await moved.getByRole("button", { name: "Confirm & send" }).count(), 0);
    assert.ok(
      await moved.locator("code").evaluateAll(
        (addresses) =>
          addresses.length === 2 &&
          addresses.every((address) => {
            const range = document.createRange();
            range.selectNodeContents(address);
            const dialog = address.closest("[role=dialog]").getBoundingClientRect();
            return [...range.getClientRects()].every((line) => line.x >= dialog.x && line.right <= dialog.right);
          }),
      ),
    );
    const screenshot = process.env.ZINGO_PRIVATE_CONTACTS_UI_SCREENSHOT;
    if (screenshot) await moved.screenshot({ path: screenshot, animations: "disabled" });
    await moved.getByRole("button", { name: "Cancel", exact: true }).click();
    await hidden(moved);
    await review.press("Space");
    await moved.getByRole("button", { name: "Verify address separately" }).click();
    assert.equal(await independent.inputValue(), "");
    assert.equal(await independent.evaluate((input) => input === document.activeElement), true);
    await independent.fill(C);
    await moved.getByRole("button", { name: "Save verification" }).click();
    await visible(moved.getByRole("alert"));
    await independent.fill(B);
    await moved.getByRole("button", { name: "Save verification" }).click();
    await hidden(moved);
    await review.press("Space");
    await visible(confirmation.getByText("Address matches your saved verification"));
    await confirm.press("Space");
    await visible(page.getByText("Demo payment checked", { exact: true }));
    await visible(page.getByText("The test executor was called. No funds were sent."));
    assert.equal(executorCalls, 1);
    assert.notEqual((await rpc("mixnet:get-status")).mode, "switched_off");
    const outputs = [{ name: "alice", address: B, amount: 250_000 }];
    const secondReview = await rpc("zns:review", "test", outputs);
    assert.equal(secondReview.ok, true);
    await app.evaluate(
      async ({ BrowserWindow }, preload) => {
        const window = new BrowserWindow({
          show: false,
          webPreferences: { preload, sandbox: true, contextIsolation: true, nodeIntegration: false },
        });
        await window.loadURL("http://localhost:3000/private-contacts-second");
      },
      path.join(project, "public/preload.js"),
    );
    const other = await appWindow(app, (url) => url === "http://localhost:3000/private-contacts-second");
    try {
      const wrongWindow = other.evaluate(
        ([token, sendOutputs]) => window.electronAPI.ipcRenderer.invoke("zns:execute", "test", token, sendOutputs),
        [secondReview.token, outputs],
      );
      await assert.rejects(wrongWindow, /stale-review/);
      assert.equal(executorCalls, 1);
    } finally {
      await other.close();
      await rpc("zns:cancel", secondReview.token);
    }
    await page.getByRole("button", { name: "Back to Send" }).click();
    fs.writeFileSync(state, "offline\n");
    await waitForLookup((result) => result.reason === "network");
    await review.press("Space");
    const unavailable = page.getByRole("dialog", { name: /The registry is unavailable/ });
    await visible(unavailable);
    assert.equal(await unavailable.getByRole("button", { name: "Confirm & send" }).count(), 0);
    await unavailable.getByRole("button", { name: "Cancel", exact: true }).click();
    await hidden(unavailable);
    fs.writeFileSync(state, "B\n");
    await waitForLookup((result) => result.address === B);
    await review.press("Space");
    await visible(confirmation.getByText("Address matches your saved verification"));
    await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
    await hidden(confirmation);
    assert.equal(executorCalls, 1);
    await app.close();
    app = await launch();
    const restartedWindow = await appWindow(app, walletUrl);
    const restarted = (...args) => invoke(restartedWindow, ...args);
    await waitForLookup((result) => result.address === B, restarted);
    const persisted = await restarted("zns:review", "test", outputs);
    assert.equal(persisted.ok, true, "the verified B binding must survive an Electron restart");
    await restarted("zns:cancel", persisted.token);
    console.log(
      JSON.stringify({
        status: "PASS",
        ui: quickSend ? "Quick Send" : "Send",
        sandbox: true,
        oldReviewRejected: true,
        changedDialogShowsFullAddresses: true,
        wrongReferenceRejected: true,
        crossWindowExecutionRejected: true,
        independentInputFocused: true,
        fullAddressesFitDialog: true,
        outageBlocked: true,
        recovered: true,
        verifiedBindingPersistedAfterRestart: true,
        dryRun: true,
        executorCalls,
        walletNymSwitchedOff: false,
      }),
    );
  } catch (e) {
    const windows = app?.windows() ?? [];
    if (windows[0] && !windows[0].isClosed()) {
      console.error((await windows[0].locator("body").innerText()).split("\n").slice(0, 55).join("\n"));
    }
    throw e;
  } finally {
    await app?.close();
    assets.closeAllConnections();
    resolver?.closeAllConnections();
    assets.close();
    resolver?.close();
  }
}

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
