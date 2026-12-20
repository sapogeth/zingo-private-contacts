// Runs the production renderer in the real sandboxed Electron app.
// Playwright is an optional test-only dependency, loaded from NODE_PATH.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { exportPublicQr } = require("./contact-key-qr");
const { setTimeout: delay } = require("node:timers/promises");
const { once } = require("node:events");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { _electron } = require("playwright");
const { A, B, C, MAX, MAX_CHANGED, rows } = require("./fixtures");
const { prepare, fixture } = require("./demo");
const { TESTNET_ENDPOINT } = require("../../public/privateContacts");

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

async function sha256(file) {
  const digest = createHash("sha256");
  for await (const chunk of fs.createReadStream(file)) digest.update(chunk);
  return digest.digest("hex");
}

async function openQuickSend(page) {
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await page.getByRole("button", { name: "Customize Dashboard" }).click();
  const customize = page.getByRole("dialog", { name: "Customize Dashboard" });
  await customize.getByRole("button", { name: /^Quick Send/ }).click();
  await page.keyboard.press("Escape");
}

async function synchronizeFundedTestnetCopy(filename) {
  const native = require("../../src/native.node");
  const server = "https://testnet.zec.rocks:443";
  const state = JSON.parse(native.init_from_b64(server, "test", "High", 3, filename));
  assert.equal(state.chain_name, "test");
  try {
    // Preserve the dedicated copy's scan state first. A full rescan can
    // temporarily report the tip while older notes are still being scanned.
    let reachedTip = false;
    for (const mode of ["sync", "rescan"]) {
      const target = Number(await native.get_latest_block_server(server));
      assert.ok(Number.isSafeInteger(target) && target > 0, "Testnet chain tip unavailable");
      if (mode === "sync") await native.run_sync();
      else await native.run_rescan();
      let complete = false;
      for (let attempt = 0; attempt < 150; attempt++) {
        const sync = await native.poll_sync();
        const report = sync.startsWith("{") ? JSON.parse(sync) : {};
        if (report.sync_failed) throw new Error(`Isolated Testnet ${mode} failed`);
        // Continuous sessions stay alive after reaching the tip.
        const progress = JSON.parse(await native.status_sync());
        const { height } = JSON.parse(await native.get_latest_block_wallet());
        if (attempt % 15 === 0)
          console.error(
            JSON.stringify({
              mode,
              height,
              target,
              blockProgress: progress.percentage_total_blocks_scanned,
              outputProgress: progress.percentage_total_outputs_scanned,
            }),
          );
        if (
          height >= target &&
          progress.total_blocks > 0 &&
          progress.total_blocks_scanned === progress.total_blocks &&
          Number.isSafeInteger(progress.total_outputs) &&
          progress.total_outputs_scanned === progress.total_outputs
        ) {
          complete = true;
          const balance = JSON.parse(await native.get_balance());
          reachedTip = height >= target;
          if (
            reachedTip &&
            ["ironwood", "orchard", "sapling"].some((pool) => balance[`confirmed_${pool}_balance`] >= 260_000)
          ) {
            await native.save_wallet_file();
            return { mode, target, height, scanComplete: true, confirmationsRequired: 3, confirmedFundsReady: true };
          }
          if (!report.sync_complete) {
            await native.stop_sync();
            for (let poll = 0; poll < 150; poll++) {
              if (!(await native.poll_sync()).startsWith("Sync task is not complete")) break;
              await delay(200);
            }
          }
          break;
        }
        await delay(2000);
      }
      if (!complete) throw new Error(`Testnet ${mode} did not finish within five minutes`);
    }
    throw new Error(
      reachedTip
        ? "The synchronized Testnet copy has insufficient confirmed shielded funds"
        : "The Testnet copy did not reach the chain tip",
    );
  } finally {
    await native.stop_sync().catch(() => {});
    native.deinitialize();
  }
}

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
  const liveMainnet = process.argv.includes("--live-mainnet");
  const livePayment = process.argv.includes("--live-payment-preview");
  const fundedPreview = process.env.ZINGO_PRIVATE_CONTACTS_FUNDED_PROFILE;
  const recipientName = process.env.ZINGO_PRIVATE_CONTACTS_RECIPIENT_NAME;
  const recipientAddress = process.env.ZINGO_PRIVATE_CONTACTS_RECIPIENT_ADDRESS;
  const walletFile = "private-contacts-test.dat";
  if (fundedPreview) {
    assert.ok(livePayment && !liveMainnet, "Funded profile is only accepted for the isolated Testnet preview");
    assert.match(recipientName ?? "", /^[a-z0-9]{1,62}$/);
    assert.match(recipientAddress ?? "", /^utest1[a-z0-9]{80,500}$/);
    assert.ok(fs.existsSync(path.join(fundedPreview, ".private-contacts-demo")));
    assert.ok(fs.existsSync(path.join(fundedPreview, ".testnet-payment-rehearsal")));
  }
  const liveRegistry = liveMainnet || livePayment || process.argv.includes("--live-registry");
  const sentinelDemo = process.argv.includes("--sentinel");
  const privacyDemo = process.argv.includes("--privacy-downgrade");
  const signedDemo = process.argv.includes("--signed-updates") || privacyDemo;
  const startupProbe = process.argv.includes("--startup-probe");
  const recovery = process.argv.includes("--recovery");
  const root = prepare({
    sentinel: sentinelDemo || (signedDemo && !privacyDemo) || startupProbe,
    recovery,
    mainnet: liveMainnet,
    livePayment,
    reserveFundedCopy: !!fundedPreview,
  });
  let readiness;
  if (fundedPreview) {
    const relativeWallet = path.join("wallets", "testnet3", walletFile);
    const source = path.join(fundedPreview, relativeWallet);
    assert.equal(fs.realpathSync(source), path.join(fs.realpathSync(fundedPreview), relativeWallet));
    assert.ok(fs.statSync(source).isFile());
    const copy = path.join(root, relativeWallet);
    fs.copyFileSync(source, copy, fs.constants.COPYFILE_EXCL);
    fs.chmodSync(copy, 0o600);
    try {
      readiness = await synchronizeFundedTestnetCopy(walletFile);
    } catch (error) {
      fs.rmSync(root, { recursive: true, force: true });
      throw error;
    }
  }
  const fixtureRoot = path.join(root, "public-signed-fixtures");
  const cli = path.join(
    project,
    "native",
    "target",
    "release",
    "examples",
    process.platform === "win32" ? "contact_key.exe" : "contact_key",
  );
  const reference = signedDemo
    ? JSON.parse(execFileSync(cli, [privacyDemo ? "privacy-fixture" : "fixture", fixtureRoot], { encoding: "utf8" }))
    : undefined;
  const originalAddress = privacyDemo ? reference.previousAddress : A;
  const state = path.join(root, "registry-state");
  const resolver = liveRegistry
    ? undefined
    : fixture(root, {
        port: 0,
        rowsForState: privacyDemo ? (stage) => rows(stage === "changed" ? B : originalAddress) : undefined,
      });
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
  let stopCapture;
  try {
    assets.listen(3000, "127.0.0.1");
    await once(assets, "listening");
    const env = {
      ...process.env,
      ZINGO_PRIVATE_CONTACTS_DEMO_DIR: root,
      ZINGO_PRIVATE_CONTACTS_FIXTURE: liveRegistry ? "0" : "1",
      ZINGO_PRIVATE_CONTACTS_UI_TEST: "1",
      ZINGO_PRIVATE_CONTACTS_MAINNET: liveMainnet ? "1" : "0",
      ZINGO_PRIVATE_CONTACTS_AUTHORIZE_TAZ: "0",
      ZINGO_PRIVATE_CONTACTS_UI_FIXTURE_PORT: resolver ? String(resolver.address().port) : "",
    };
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.ZINGO_PRIVATE_CONTACTS_SMOKE;
    const launch = () => _electron.launch({ executablePath: require("electron"), args: ["."], cwd: project, env });
    const startupStarted = performance.now();
    app = await launch();
    const page = await appWindow(app, walletUrl);
    const rendererReadyMs = performance.now() - startupStarted;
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
    const captureDir = process.env.ZINGO_PRIVATE_CONTACTS_CAPTURE_DIR;
    const capture = async (filename, target) => {
      if (!captureDir) return;
      fs.mkdirSync(captureDir, { recursive: true });
      await target.screenshot({ path: path.join(captureDir, filename + ".png"), animations: "disabled" });
    };
    if (liveRegistry) {
      const chain = liveMainnet ? "main" : "test";
      const probe = () => rpc("zns:resolve", "privatecontactsintegrationprobe", chain);
      const deadline = performance.now() + 180_000;
      let response;
      do {
        response = await probe();
        if (response.ok || response.reason === "not-found") break;
        await delay(1000);
      } while (performance.now() < deadline);
      if (!response?.ok && response?.reason !== "not-found") {
        const { mode } = await rpc("mixnet:get-status");
        throw new Error(`Live Nym snapshot did not arrive (lookup: ${response?.reason}, transport: ${mode})`);
      }
      if (liveMainnet) {
        assert.equal((await rpc("zns:sentinel", "main", false, false)).monitored, 0);
        assert.equal((await rpc("zns:resolve", "privatecontactsintegrationprobe", "test")).reason, "disabled");
        await assert.rejects(rpc("zns:execute", "main", "not-a-token", []), /preview-only/);
        if (captureDir) {
          await page.getByRole("link", { name: "Address Book", exact: true }).click();
          const panel = page.getByRole("region", { name: "Contact Sentinel" });
          await visible(panel.getByText("Mainnet · ZEC"));
          await capture("mainnet-sentinel", panel);
        }
        const opened = await page.evaluate(() =>
          window.electronAPI.native.init_from_b64("", "test", "High", 3, "network-switch-test.dat"),
        );
        assert.equal(JSON.parse(opened).chain_name, "test");
        assert.equal((await probe()).reason, "disabled");
      }
      if (livePayment) {
        await assert.rejects(rpc("zns:execute", "test", "not-a-token", []), /preview-only/);
        if (captureDir) {
          await page.getByRole("link", { name: "Address Book", exact: true }).click();
          const panel = page.getByRole("region", { name: "Contact Sentinel" });
          await visible(panel.getByText("Testnet · TAZ"));
          await capture("testnet-sentinel", panel);
        }
      }
      let fundedReview;
      if (fundedPreview) {
        await page.waitForFunction(
          async () => {
            const balance = JSON.parse(await window.electronAPI.native.get_balance());
            return ["ironwood", "orchard", "sapling"].some((pool) => balance[`confirmed_${pool}_balance`] >= 260_000);
          },
          null,
          { timeout: 180_000, polling: 2_000 },
        );
        const lookup = await rpc("zns:resolve", recipientName, "test");
        assert.ok(
          lookup.ok && lookup.address === recipientAddress && !lookup.fixture,
          "Independent address differs from live snapshot",
        );
        assert.equal((await rpc("zns:contact", "test", recipientName)).kind, "unverified");
        const alias = recipientName + ".zec";
        const memo = "Private Contacts Testnet review";
        await page.getByRole("link", { name: "Send", exact: true }).click();
        await page.getByRole("textbox", { name: "Recipient address", exact: true }).fill(alias);
        await page.getByRole("button", { name: "Pay " + alias, exact: true }).click();
        await page.getByRole("spinbutton", { name: "Amount", exact: true }).fill("0.0025");
        await page.getByRole("textbox", { name: "Memo", exact: true }).fill(memo);
        const review = page.getByRole("button", { name: "Review & send", exact: true });
        await review.press("Space");
        const first = page.getByRole("dialog", { name: "Not verified" });
        await first.getByRole("button", { name: "Verify address separately" }).click();
        const independent = first.getByRole("textbox", { name: "Independent address" });
        assert.equal(await independent.inputValue(), "");
        await independent.fill(recipientAddress);
        await first.getByRole("button", { name: "Save verification" }).click();
        await hidden(first);
        const verified = await rpc("zns:contact", "test", recipientName);
        assert.equal(verified.kind, "matches");
        assert.equal(verified.verificationMethod, "verified");
        assert.equal(verified.enrolled, false);
        await review.click();
        const final = page.getByRole("dialog", { name: "Confirm Transaction" });
        const inspectReview = async (screenshot) => {
          await visible(final.getByText("Testnet rehearsal: review only. No transaction will be sent."));
          await visible(final.getByText("Address matches your saved verification"));
          await visible(final.getByText(memo, { exact: true }));
          const address = final.getByRole("button", { name: "Copy address" });
          assert.equal(await address.getAttribute("title"), recipientAddress);
          assert.match(await final.innerText(), /0\.0025 TAZ/);
          assert.equal(await final.getByRole("button", { name: "Confirm & send" }).count(), 0);
          const valueOf = (label) =>
            final
              .locator("dl > div")
              .filter({ has: page.locator("dt").filter({ hasText: label }) })
              .locator("dd");
          const feeText = await valueOf(/^Network fee$/).innerText();
          const poolText = await valueOf(/^Selected output pools in proposal order$/).innerText();
          await capture(screenshot, final);
          await final.getByRole("button", { name: "Cancel", exact: true }).click();
          await hidden(final);
          return { feeText, poolText };
        };
        const send = await inspectReview("funded-testnet-review");
        await openQuickSend(page);
        await page.getByRole("textbox", { name: "Zcash address", exact: true }).fill(alias);
        await page.getByRole("button", { name: "Pay " + alias, exact: true }).click();
        await page.getByRole("textbox", { name: "ZEC amount", exact: true }).fill("0.0025");
        await page.getByRole("textbox", { name: "Encrypted memo (optional)", exact: true }).fill(memo);
        await review.click();
        const quick = await inspectReview("funded-testnet-quick-review");
        assert.deepEqual(quick, send);
        const started = performance.now();
        const quote = await rpc("zns:review", "test", [
          { name: recipientName, address: recipientAddress, amount: 250_000, memo },
        ]);
        const nativeQuoteRoundTripMs = Math.round((performance.now() - started) * 100) / 100;
        assert.ok(quote.ok && quote.testnetPreview && quote.pools.length === 1);
        assert.ok(["Sapling", "Orchard", "Ironwood"].includes(quote.pools[0]));
        assert.ok(send.feeText.startsWith(`${quote.fee / 100_000_000} TAZ`));
        assert.equal(send.poolText, quote.pools[0]);
        await rpc("zns:cancel", quote.token);
        fundedReview = {
          status: "PASS",
          sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: project, encoding: "utf8" }).trim(),
          workingTree: execFileSync("git", ["status", "--porcelain"], { cwd: project, encoding: "utf8" }).trim()
            ? "modified"
            : "clean",
          environment: {
            electron: require("electron/package.json").version,
            node: process.version,
            os: os.type() + " " + os.release(),
            arch: process.arch,
            application: require("../../package.json").version,
            nativeAddonSha256: await sha256(path.join(project, "src", "native.node")),
          },
          sampledAtUtc: new Date().toISOString(),
          readiness,
          registry: { endpoint: TESTNET_ENDPOINT, transport: "nym", fixture: false },
          recipientName: alias,
          independentAddressMatched: true,
          contactTransitions: ["unverified", "independently-verified", "native-review"],
          amountZat: 250_000,
          memo,
          feeZat: quote.fee,
          nativePools: quote.pools,
          nativeQuoteRoundTripMs,
          finalReviewVisible: true,
          quickSendReviewVisible: true,
          sendAndQuickSendNativeQuoteAgreed: true,
          sendButtonAvailable: false,
          desktopSendClicked: false,
          recipientConfirmation: false,
        };
      }
      assert.notEqual((await rpc("mixnet:get-status")).mode, "switched_off");
      await rpc("mixnet:disable");
      assert.equal((await probe()).reason, "disabled");
      console.log(
        JSON.stringify({
          status: "PASS",
          network: chain,
          liveNymWalletSnapshot: true,
          ...(livePayment && {
            isolatedTestnetPreview: true,
            fundedProposal: fundedReview ?? {
              status: "REQUIRES OWNER",
              reason: "Funded isolated wallet input omitted",
            },
          }),
          lookupAfterNymOff: "disabled",
          broadcast: false,
        }),
      );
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
    await waitForLookup((result) => result.address === originalAddress);
    const original = await rpc("mixnet:get-status");
    assert.notEqual(original.mode, "switched_off");
    assert.equal(original.localFixture, true);
    if (recovery) {
      const ready = await rpc("zns:resolve", "alice", "test");
      const openWallet = (filename) =>
        page.evaluate(
          (file) => window.electronAPI.native.init_from_b64("https://testnet.zec.rocks:443", "test", "High", 3, file),
          filename,
        );
      assert.equal((await rpc("zns:contact", "test", "alice")).kind, "unverified");
      assert.equal(await rpc("zns:verify", "test", "alice", A, A, ready.revision), true);
      const outputs = [{ name: "alice", address: A, amount: 25000 }];
      const old = await rpc("zns:review", "test", outputs);
      assert.ok(old.ok);
      await openWallet("recovery-second-test.dat");
      await waitForLookup((result) => result.address === A);
      assert.equal((await rpc("zns:contact", "test", "alice")).kind, "unverified");
      await assert.rejects(rpc("zns:execute", "test", old.token, outputs), /stale-review/);
      await openWallet("private-contacts-test.dat");
      await waitForLookup((result) => result.address === A);
      assert.equal((await rpc("zns:contact", "test", "alice")).kind, "matches");

      await app.evaluate(({ safeStorage }) => {
        safeStorage.isEncryptionAvailable = () => false;
      });
      const blocked = await rpc("zns:sentinel", "test", false, true);
      assert.equal(blocked.kind, "storage");
      assert.equal(blocked.monitored, 0);
      await page.getByRole("link", { name: "Address Book", exact: true }).click();
      await visible(page.getByText(/Unlock or restore the system key service/));
      await assert.rejects(rpc("zns:review", "test", outputs), /storage/);

      await app.close();
      app = await launch();
      const restartedWindow = await appWindow(app, walletUrl);
      const restarted = (...args) => invoke(restartedWindow, ...args);
      await waitForLookup((result) => result.address === A, restarted);
      assert.equal((await restarted("zns:contact", "test", "alice")).kind, "matches");
      await app.close();
      app = undefined;
      const settingsPath = path.join(root, "Zingo PC", "settings.json");
      const settings = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
      assert.ok(settings.privateContacts?.test, "Expected an actual protected bucket in this isolated profile");
      delete settings.privateContacts;
      fs.writeFileSync(settingsPath, JSON.stringify(settings));
      app = await launch();
      const emptyWindow = await appWindow(app, walletUrl);
      const empty = (...args) => invoke(emptyWindow, ...args);
      await waitForLookup((result) => result.address === A, empty);
      assert.equal((await empty("zns:contact", "test", "alice")).kind, "unverified");
      await emptyWindow.getByRole("link", { name: "Address Book", exact: true }).click();
      await visible(emptyWindow.getByText(/This profile has no saved verifications/));
      console.log(
        JSON.stringify({
          status: "PASS",
          synthetic: true,
          profileInitiallyUnverified: true,
          protectedStorageFailureBlocked: true,
          walletScoped: true,
          restartPreserved: true,
          missingStorageRequiresIndependentVerification: true,
        }),
      );
      return;
    }
    if (startupProbe) {
      await visible(page.getByText("100 monitored contacts", { exact: true }));
      const dashboardReadyMs = performance.now() - startupStarted;
      const started = performance.now();
      await page.getByRole("button", { name: "Open Address Book" }).click();
      await visible(page.getByText("100 address matches", { exact: true }));
      console.log(
        JSON.stringify({
          status: "PASS",
          synthetic: true,
          rendererReadyMs,
          dashboardReadyMs,
          addressBookVisibleMs: performance.now() - started,
        }),
      );
      return;
    }
    if (signedDemo) {
      await app.evaluate(({ dialog }, directory) => {
        let imports = 0;
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [directory + (imports++ === 0 ? "/invalid.zcontact" : "/valid.zcontact")],
        });
        const realPrompt = dialog.showMessageBox;
        dialog.showMessageBox = async (window, options) =>
          options.message === "Pin this independently verified contact key?" ||
          options.message === "Replace the pinned contact key?" ||
          options.message === "Accept this signed contact update?" ||
          options.message === "Change this contact’s shielded-payment requirement?" ||
          options.message === "Payment privacy has changed"
            ? { response: 1 }
            : realPrompt.call(dialog, window, options);
      }, fixtureRoot);

      const dashboard = page.getByRole("link", { name: "Dashboard", exact: true });
      if (privacyDemo) {
        const old = await rpc("zns:resolve", "alice", "test");
        assert.equal(await rpc("zns:verify", "test", "alice", originalAddress, originalAddress, old.revision), true);
      }
      const started = performance.now();
      await page.getByRole("button", { name: "Open Address Book" }).click();
      await visible(page.getByText(privacyDemo ? "1 address matches" : "100 address matches", { exact: true }));
      const addressBookVisibleMs = performance.now() - started;
      await page.getByRole("button", { name: "Show more monitored contacts" }).click();
      await page.getByRole("button", { name: "Contact details for alice.zec" }).press("Enter");
      const matches = page.getByRole("dialog", { name: "Address matches your saved verification" });
      await matches.getByRole("button", { name: "Pin Bonsai contact signing key" }).click();
      if (!privacyDemo) {
        const keyFile = path.join(fixtureRoot, "public-key.json");
        const image = path.join(fixtureRoot, "public-key.png");
        fs.writeFileSync(keyFile, JSON.stringify({ publicKey: reference.publicKey }));
        const html = await exportPublicQr(keyFile);
        await app.evaluate(
          async ({ BrowserWindow }, { html, image }) => {
            const exportWindow = new BrowserWindow({
              show: false,
              width: 550,
              height: 580,
              webPreferences: { sandbox: true },
            });
            try {
              await exportWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
              const bitmap = await exportWindow.webContents.capturePage();
              process.getBuiltinModule("node:fs").writeFileSync(image, bitmap.toPNG());
            } finally {
              exportWindow.destroy();
            }
          },
          { html, image },
        );
        await matches.getByLabel("Import public key QR image").setInputFiles(image);
        await matches.getByRole("textbox", { name: "Contact public key (80 hex characters)" }).waitFor();
        for (
          let attempt = 0;
          attempt < 30 &&
          (await matches.getByRole("textbox", { name: "Contact public key (80 hex characters)" }).inputValue()) !==
            reference.publicKey;
          attempt++
        )
          await delay(100);
        assert.equal(
          await matches.getByRole("textbox", { name: "Contact public key (80 hex characters)" }).inputValue(),
          reference.publicKey,
        );
        assert.equal(await matches.getByLabel("Fingerprint from a separate trusted channel").inputValue(), "");
        assert.equal(await matches.getByRole("button", { name: "Review and pin key" }).isEnabled(), false);
      } else {
        await matches
          .getByRole("textbox", { name: "Contact public key (80 hex characters)" })
          .fill(reference.publicKey);
      }
      await matches.getByLabel("Fingerprint from a separate trusted channel").fill(reference.fingerprint);
      await matches.getByRole("button", { name: "Review and pin key" }).click();
      await matches.getByText("Contact key details", { exact: true }).press("Enter");
      await visible(matches.getByText(reference.fingerprint, { exact: true }));
      if (!privacyDemo) await capture("verified-recipient", matches);
      await matches.getByRole("button", { name: "Cancel", exact: true }).click();

      if (privacyDemo) assert.equal(await rpc("zns:shielded-policy", "test", "alice", true), true);
      const output = [{ name: "alice", address: originalAddress, amount: 250_000 }];
      const old = await rpc("zns:review", "test", output);
      assert.ok(old.ok);
      fs.writeFileSync(state, "changed\n");
      await waitForLookup((result) => result.address === B);
      await assert.rejects(rpc("zns:execute", "test", old.token, output), /stale-review/);

      await page.getByRole("link", { name: "Send", exact: true }).click();
      await page.getByRole("textbox", { name: "Recipient address", exact: true }).fill("alice.zec");
      await page.getByRole("button", { name: "Pay alice.zec", exact: true }).click();
      await page.getByRole("spinbutton", { name: "Amount", exact: true }).fill("0.0025");
      const review = page.getByRole("button", { name: "Review & send", exact: true });
      await review.press("Space");
      const changed = page.getByRole("dialog", { name: "This Zcash Name points to a new address" });
      await visible(
        changed.getByText(
          privacyDemo
            ? "Contact key confirmed · Shielded only"
            : "Contact key confirmed · Transparent payments allowed",
        ),
      );
      const importButton = changed.getByRole("button", { name: "Verify signed update", exact: true });
      const captureFrames = process.env.ZINGO_PRIVATE_CONTACTS_CAPTURE_VIDEO_DIR;
      if (captureFrames) {
        fs.mkdirSync(captureFrames, { recursive: true });
        let active = true;
        let captureError;
        const recording = (async () => {
          for (let frame = 0; active; frame++) {
            await page.screenshot({ path: path.join(captureFrames, `frame-${String(frame).padStart(4, "0")}.jpg`) });
            await delay(125);
          }
        })().catch((error) => {
          captureError = error;
        });
        stopCapture = async () => {
          active = false;
          await recording;
          if (captureError) throw captureError;
        };
        await delay(1200);
      }
      if (!privacyDemo) await capture("changed-destination", changed);
      await importButton.click();
      await visible(changed.getByText("The file signature did not verify against the pinned contact key."));
      if (privacyDemo) {
        await importButton.click();
        await visible(changed.getByText("Update blocked — shielded destination required"));
        await visible(changed.getByText(/Payment paused by your privacy preference/));
        await visible(changed.getByText(/This contact requires a shielded payment/));
        await visible(changed.getByText("Bonsai signature verified"));
        assert.equal(await changed.getByRole("button", { name: "Review signed update" }).count(), 0);
        await capture("privacy-policy-blocked", changed);
        if (stopCapture) {
          await delay(2500);
          await stopCapture();
          stopCapture = undefined;
        }
        assert.equal((await rpc("zns:contact", "test", "alice")).previous, originalAddress);
        assert.equal(await rpc("zns:shielded-policy", "test", "alice", false), true);
      }
      const importStarted = performance.now();
      await importButton.click();
      await visible(changed.getByText("Bonsai signature verified"));
      const importToVerifiedMs = performance.now() - importStarted;
      if (privacyDemo) await visible(changed.getByText(/Payment privacy has changed/));
      await capture(privacyDemo ? "privacy-review" : "signed-update", changed);
      if (stopCapture) {
        await delay(2500);
        await stopCapture();
      }
      assert.equal((await rpc("zns:contact", "test", "alice")).previous, originalAddress);
      assert.equal(executorCalls, 0);
      const screenshot = process.env.ZINGO_PRIVATE_CONTACTS_UI_SCREENSHOT;
      if (screenshot) {
        const setHeight = (height) =>
          app.evaluate(({ BrowserWindow }, targetHeight) => {
            const walletWindow = BrowserWindow.getAllWindows().find((window) =>
              window.webContents.getURL().startsWith("http://localhost:3000/"),
            );
            walletWindow.setSize(1150, targetHeight);
          }, height);
        if (privacyDemo) await setHeight(700);
        await changed.screenshot({ path: screenshot, animations: "disabled" });
        if (privacyDemo) await setHeight(600);
      }
      const acceptStarted = performance.now();
      await changed.getByRole("button", { name: "Review signed update" }).click();
      await hidden(changed);
      const accepted = await rpc("zns:contact", "test", "alice");
      const acceptToStateMs = performance.now() - acceptStarted;
      assert.equal(accepted.kind, "matches");
      assert.equal(accepted.previous, B);
      assert.equal(accepted.sequence, 1);
      assert.equal(executorCalls, 0);
      await review.press("Space");
      const confirmation = page.getByRole("dialog", { name: "Confirm Transaction" });
      await visible(confirmation.getByText("Address matches your saved verification"));
      if (!privacyDemo) await capture("synthetic-payment-review", confirmation);
      await confirmation.getByRole("button", { name: "Confirm & send" }).press("Space");
      await visible(page.getByText("Demo payment checked", { exact: true }));
      assert.equal(executorCalls, 1);
      await page.getByRole("button", { name: "Back to Send" }).click();
      await dashboard.click();
      await page.getByRole("button", { name: "Customize Dashboard" }).click();
      await page
        .getByRole("dialog", { name: "Customize Dashboard" })
        .getByRole("button", { name: /^Quick Send/ })
        .click();
      await page.keyboard.press("Escape");
      await page.getByRole("textbox", { name: "Zcash address", exact: true }).fill("alice.zec");
      await page.getByRole("button", { name: "Pay alice.zec", exact: true }).click();
      await page.getByRole("textbox", { name: "ZEC amount", exact: true }).fill("0.0025");
      await review.press("Space");
      await visible(confirmation.getByText("Address matches your saved verification"));
      await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
      assert.equal(executorCalls, 1);
      if (!privacyDemo && process.platform !== "win32") {
        const replacementFile = path.join(root, "ephemeral-replacement.key");
        let replacement;
        try {
          replacement = JSON.parse(execFileSync(cli, ["keygen", replacementFile], { encoding: "utf8" }));
        } finally {
          if (fs.existsSync(replacementFile)) fs.unlinkSync(replacementFile);
        }
        assert.equal(
          await rpc("zns:enroll-key", "test", "alice", replacement.publicKey, reference.fingerprint, "en"),
          false,
        );
        assert.equal(
          await rpc("zns:enroll-key", "test", "alice", replacement.publicKey, replacement.fingerprint, "en"),
          true,
        );
        const replaced = await rpc("zns:contact", "test", "alice");
        assert.equal(replaced.fingerprint, replacement.fingerprint);
        assert.equal(replaced.sequence, 1);
      }
      console.log(
        JSON.stringify({
          status: "PASS",
          synthetic: true,
          realNativeBonsai: true,
          ...(!privacyDemo && process.platform !== "win32" && { independentKeyReplacement: true }),
          ...(!privacyDemo && { publicKeyQrImported: true, qrDidNotEnrollTrust: true }),
          ...(privacyDemo && { privacyDowngradeWarning: true, shieldedPolicyRejectedSignedUpdate: true }),
          invalidRejected: true,
          oldReviewRejected: true,
          freshSend: true,
          freshQuickSend: true,
          executorCalls,
          rendererReadyMs,
          addressBookVisibleMs,
          importToVerifiedMs,
          acceptToStateMs,
        }),
      );
      return;
    }
    if (sentinelDemo) {
      const dashboard = page.getByRole("link", { name: "Dashboard", exact: true });
      await visible(page.getByText("100 monitored contacts", { exact: true }));
      const openAddressBook = page.getByRole("button", { name: "Open Address Book" });
      const renderSamples = [];
      for (let index = 0; index < 7; index++) {
        const started = performance.now();
        await openAddressBook.click();
        await visible(page.getByText("100 address matches", { exact: true }));
        renderSamples.push(Math.round((performance.now() - started) * 10) / 10);
        if (index < 6) await dashboard.click();
      }
      await visible(page.getByText("Synthetic testnet fixture", { exact: true }));
      const outputs = [{ name: "max", address: MAX, amount: 250_000 }];
      const old = await rpc("zns:review", "test", outputs);
      assert.equal(old.ok, true);

      fs.writeFileSync(state, "changed\n");
      await visible(page.getByText("97 address matches", { exact: true }));
      await visible(page.getByText("3 require attention", { exact: true }));
      assert.equal((await rpc("zns:contact", "test", "max")).current, MAX_CHANGED);
      assert.equal((await rpc("zns:contact", "test", "bob")).kind, "expired");
      fs.writeFileSync(state, "restored\n");
      await visible(page.getByText("Previously observed address change", { exact: true }));
      await assert.rejects(rpc("zns:execute", "test", old.token, outputs), /stale-review/);
      assert.equal((await rpc("zns:review", "test", outputs)).status.kind, "restored");
      const screenshot = process.env.ZINGO_PRIVATE_CONTACTS_UI_SCREENSHOT;
      if (screenshot) {
        await page.getByRole("heading", { name: "Address Book", exact: true }).evaluate((heading) => {
          heading.scrollIntoView({ block: "end" });
        });
        await page.screenshot({ path: screenshot, animations: "disabled" });
      }

      const sentinelPanel = page.getByRole("region", { name: "Contact Sentinel" });
      await capture("contractor-sentinel", sentinelPanel);
      await sentinelPanel.getByRole("button", { name: "Contact details for max.zec" }).press("Enter");
      const details = page.getByRole("dialog", { name: "Previously observed address change" });
      await visible(details.getByRole("button", { name: "Verify address separately" }));
      await details.getByText("Verification details", { exact: true }).click();
      const timeline = details.getByRole("list", { name: "Recent contact history" });
      assert.equal(await timeline.getByRole("listitem").count(), 2);
      assert.match(await timeline.getByRole("listitem").first().innerText(), new RegExp(MAX_CHANGED));
      assert.match(await timeline.getByRole("listitem").last().innerText(), new RegExp(MAX));
      await capture("observed-contact-history", details);
      await details.getByRole("button", { name: "Cancel", exact: true }).click();
      await dashboard.click();
      await page.getByRole("button", { name: "Hide amounts", exact: true }).click();
      await hidden(openAddressBook);
      await page.getByRole("link", { name: "Address Book", exact: true }).click();
      await visible(sentinelPanel);
      assert.equal(await sentinelPanel.getByText("max.zec", { exact: true }).count(), 0);
      assert.equal(await sentinelPanel.getByText("100 monitored contacts", { exact: true }).count(), 0);

      const protectedWriteSamples = await app.evaluate(
        ({ safeStorage }, { directory, address }) => {
          const fs = process.getBuiltinModule("node:fs");
          const target = directory + "/synthetic-benchmark";
          const measurements = {};
          for (const size of [10, 100, 500, 1000, 10000]) {
            const records = Object.fromEntries(
              Array.from({ length: size }, (_, index) => [`contact${index}`, { address, interrupted: true }]),
            );
            measurements[size] = Array.from({ length: 30 }, () => {
              const started = performance.now();
              const encrypted = safeStorage.encryptString(JSON.stringify(records)).toString("base64");
              fs.writeFileSync(target + ".next", JSON.stringify({ privateContacts: encrypted }), { mode: 0o600 });
              fs.renameSync(target + ".next", target);
              return Math.round((performance.now() - started) * 10000) / 10000;
            });
          }
          fs.unlinkSync(target);
          return measurements;
        },
        { directory: root, address: A },
      );

      await app.close();
      app = await launch();
      app.process().stdout.on("data", (chunk) => {
        for (const hit of String(chunk).matchAll(/executor calls: (\d+)/g)) executorCalls = Number(hit[1]);
      });
      const restartedWindow = await appWindow(app, walletUrl);
      const restarted = (...args) => invoke(restartedWindow, ...args);
      await waitForLookup((result) => result.address === B, restarted);
      assert.equal((await restarted("zns:contact", "test", "max")).kind, "restored");
      await restartedWindow.getByRole("link", { name: "Send", exact: true }).click();
      await restartedWindow.getByRole("textbox", { name: "Recipient address", exact: true }).fill("max.zec");
      await restartedWindow.getByRole("button", { name: "Pay max.zec", exact: true }).click();
      await restartedWindow.getByRole("spinbutton", { name: "Amount", exact: true }).fill("0.0025");
      const review = restartedWindow.getByRole("button", { name: "Review & send", exact: true });
      await review.press("Space");
      const restored = restartedWindow.getByRole("dialog", { name: "Previously observed address change" });
      await visible(restored);
      await restored.getByRole("button", { name: "Verify address separately" }).click();
      await restored.getByRole("textbox", { name: "Independent address" }).fill(MAX);
      await restored.getByRole("button", { name: "Save verification" }).click();
      await hidden(restored);
      await review.press("Space");
      await restartedWindow.getByRole("button", { name: "Confirm & send", exact: true }).press("Space");
      await visible(restartedWindow.getByText("Demo payment checked", { exact: true }));
      await visible(restartedWindow.getByText("The test executor was called. No funds were sent."));
      assert.equal(executorCalls, 1);
      console.log(
        JSON.stringify({
          status: "PASS",
          synthetic: true,
          monitored: 100,
          matches: 97,
          attention: 3,
          restoredAfterRestart: true,
          oldReviewRejected: true,
          dryRun: true,
          executorCalls,
          keyboardReview: true,
          discreetMode: true,
          addressBookNavigationToVisibleMs: renderSamples,
          protectedSyntheticFileWriteMs: protectedWriteSamples,
        }),
      );
      return;
    }
    if (quickSend) {
      await openQuickSend(page);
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
    await visible(moved.locator("code").filter({ hasText: A }));
    await visible(moved.locator("code").filter({ hasText: B }));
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
    if (!fundedPreview && windows[0] && !windows[0].isClosed()) {
      console.error((await windows[0].locator("body").innerText()).split("\n").slice(0, 55).join("\n"));
    }
    throw e;
  } finally {
    await stopCapture?.().catch(() => {});
    await app?.close();
    if (fundedPreview) fs.rmSync(root, { recursive: true, force: true });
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
