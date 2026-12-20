const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const { once } = require("node:events");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { _electron, chromium, firefox, webkit } = require("playwright");

async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zingo-demo-browser-"));
  const entry = path.join(dir, "main.cjs");
  const root = path.resolve(__dirname, "../../demo");
  const site = path.dirname(root);
  const prefix = "/zingo-private-contacts/";
  const mime = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".webp": "image/webp",
    ".png": "image/png",
    ".json": "application/json",
  };
  const server = http
    .createServer((request, response) => {
      const pathname = new URL(request.url, "http://localhost").pathname;
      const filename = path.resolve(site, pathname.slice(prefix.length) || "index.html");
      if (
        !pathname.startsWith(prefix) ||
        (filename !== path.join(site, "index.html") && !filename.startsWith(root + path.sep)) ||
        !fs.existsSync(filename) ||
        !fs.statSync(filename).isFile()
      ) {
        response.writeHead(404).end();
        return;
      }
      response.setHeader("Content-Type", mime[path.extname(filename)] ?? "application/octet-stream");
      fs.createReadStream(filename).pipe(response);
    })
    .listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${server.address().port}${prefix}`;
  const hosted = process.env.DEMO_HOSTED === "1";
  const target = hosted ? "https://sapogeth.github.io/zingo-private-contacts/" : url;
  const engine = process.env.DEMO_ENGINE || "electron";
  const browserTypes = new Map(Object.entries({ chromium, firefox, webkit }));
  fs.writeFileSync(
    entry,
    `const { app, BrowserWindow } = require("electron");
    app.whenReady().then(() => new BrowserWindow({ width: 1120, height: 820, show: false,
      webPreferences: { sandbox: true, contextIsolation: true } }).loadURL(${JSON.stringify(target)}));`,
  );
  let app, browser;
  try {
    let page;
    if (engine === "electron") {
      app = await _electron.launch({
        executablePath: require("electron"),
        args: [entry, `--user-data-dir=${dir}/profile`],
      });
      page = await app.firstWindow();
    } else {
      assert.ok(browserTypes.has(engine), "Unknown browser engine");
      browser = await browserTypes.get(engine).launch();
      page = await browser.newPage();
      await page.goto(target);
    }
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      if (response.status() >= 400) errors.push(response.url());
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.getByRole("heading", { name: "Private trust. Verifiable actions." }).waitFor();
    for (const width of [320, 375, 768, 1366, 1920]) {
      await page.setViewportSize({ width, height: 860 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (process.env.DEMO_SCREENSHOT)
        await page.screenshot({ path: `${process.env.DEMO_SCREENSHOT}-landing-${width}.png`, fullPage: true });
    }
    for (const [name, sample] of [
      ["Wallets", "fresh review"],
      ["Apps", "audience"],
      ["Devices", "replay"],
      ["People", "independently"],
    ]) {
      await page.getByRole("button", { name: new RegExp(name) }).press("Enter");
      await page.locator("#relationship").filter({ hasText: sample }).waitFor();
    }
    await page.evaluate(fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8"));
    const landingViolations = await page.evaluate(async () =>
      (await window.axe.run()).violations.map((entry) => entry.id),
    );
    assert.deepEqual(landingViolations, [], "Landing accessibility");
    if (process.env.DEMO_SCREENSHOT) {
      for (const width of [375, 1366]) {
        await page.setViewportSize({ width, height: 860 });
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: `${process.env.DEMO_SCREENSHOT}-landing-hero-${width}.png` });
      }
    }
    await page.getByRole("link", { name: /Open signature lab/ }).click();
    await page.waitForLoadState("load");
    await page.locator("#valid-sample").press("Enter");
    await page
      .locator("#verdict")
      .filter({ hasText: /Signature verified/ })
      .waitFor();
    await page.getByRole("link", { name: "Back to project" }).click();
    await page.getByRole("link", { name: /Open wallet walkthrough/ }).click();
    const heading = page.getByRole("heading", { name: "Your contact’s address changed. Should you still trust it?" });
    await heading.waitFor();
    if (hosted) assert.equal(new URL(page.url()).pathname, prefix + "demo/index.html");
    await page.locator(".hero img").evaluate((img) => img.decode());
    const nav = page.getByRole("navigation", { name: "Wallet scenarios" });
    const next = page.locator("#next");
    const outcome = page.locator("#outcome");
    for (const [width, height] of [
      [320, 568],
      [375, 812],
      [390, 844],
      [768, 1024],
      [1024, 768],
      [1366, 768],
      [1440, 900],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (process.env.DEMO_SCREENSHOT) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: `${process.env.DEMO_SCREENSHOT}-hero-${width}.png` });
      }
      for (const [sample, expected] of [
        ["valid", "Signature verified — wallet trust has not been evaluated"],
        ["other", "Update rejected — signing key mismatch"],
        ["changed", "Invalid signature"],
        ["expired", "Update rejected — expired"],
      ]) {
        await page.locator("#" + sample + "-sample").press("Enter");
        await page.locator("#verdict").filter({ hasText: expected }).waitFor({ timeout: 5000 });
        const notEvaluated = await page.locator("#fields").getByText("Not evaluated", { exact: true }).count();
        assert.ok(hosted ? notEvaluated >= 5 : notEvaluated === 6);
        if (sample === "expired") assert.match(await page.locator("#fields").innerText(), /Expired/);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      await page.locator("#clear").click();
      await nav.getByRole("button", { name: "Verified payment" }).press("Enter");
      await nav.getByRole("button", { name: "Walk through a changed address" }).press("Enter");
      await next.press("Enter");
      await page.locator("#previous").press("Enter");
      assert.match(await page.locator("#position").innerText(), /1 of 8/);
      for (let index = 0; index < 7; index++) await next.press("Enter");
      await page.getByRole("heading", { name: "A confirmed Testnet payment" }).waitFor();
      assert.equal(await page.getByRole("link", { name: "Open transaction and recorded evidence" }).isVisible(), true);
      await nav.getByRole("button", { name: "Verified payment" }).press("Enter");
      await next.press("Enter");
      await page.getByRole("heading", { name: "Payment review ready" }).waitFor();
      assert.equal(await next.isEnabled(), false);
      await nav.getByRole("button", { name: "Unexpected address change" }).press("Enter");
      assert.equal(await outcome.locator(".address").count(), 2);
      await next.press("Enter");
      await nav.getByRole("button", { name: "Authenticated update" }).press("Enter");
      for (let index = 0; index < 3; index++) await next.press("Enter");
      await page.getByRole("heading", { name: "Review the accepted destination" }).waitFor();
      await page.getByRole("button", { name: /Contractor 100/ }).press("Enter");
      await page.getByRole("button", { name: "Open this scenario" }).press("Enter");
      await next.press("Enter");
      assert.match(await outcome.textContent(), /Verified.*Paused by your privacy preference/);
      if (process.env.DEMO_SCREENSHOT)
        await page.screenshot({ path: `${process.env.DEMO_SCREENSHOT}-${width}.png`, fullPage: true });
      await nav.getByRole("button", { name: "Restored address" }).press("Enter");
      await next.press("Enter");
      assert.match(await outcome.textContent(), /A → B → A/);
      await nav.getByRole("button", { name: "Network unavailable" }).press("Enter");
      assert.match(await outcome.textContent(), /Fallback disabled/);
      await nav.getByRole("button", { name: "Mainnet and Testnet" }).press("Enter");
      await next.press("Enter");
      assert.match(await outcome.textContent(), /Preview only/);
      await page.getByRole("button", { name: "Restart demo" }).press("Enter");
      assert.equal(await next.isEnabled(), true);
    }
    await page.locator("#benchmark").press("Enter");
    await page.getByText(/Measured locally on this device/).waitFor({ timeout: 5000 });
    await page.getByText("Click to result frame").waitFor();
    if (!hosted)
      for (const label of ["WASM compile and instantiate", "WASM binary", "WASM linear memory after verification"])
        assert.ok(await page.getByText(label, { exact: true }).isVisible());
    console.log(await page.locator("#fields").innerText());
    await page.evaluate(fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8"));
    const violations = await page.evaluate(async () =>
      (
        await window.axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] },
        })
      ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    );
    console.log("Accessibility", JSON.stringify(violations));
    assert.deepEqual(violations, []);
    if (app) {
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(2));
      await page.setViewportSize({ width: 1366, height: 768 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(1));
    }
    assert.deepEqual(errors, []);
    const keys = JSON.parse(fs.readFileSync(path.join(root, "examples/keys.json")));
    await page.locator("#public-key").fill(keys.publicKey);
    await page.locator("#record").setInputFiles(path.join(root, "examples/alice.zcontact"));
    await page.locator("#check").click();
    await page.locator("#fields").filter({ hasText: "Valid under the supplied public key" }).waitFor({ timeout: 5000 });
    await page
      .locator("#record")
      .setInputFiles({ name: "too-large.zcontact", mimeType: "application/json", buffer: Buffer.alloc(18001) });
    await page.locator("#check").click();
    await page.locator("#verdict").filter({ hasText: "18,000" }).waitFor();
    const report = await (await fetch(new URL("data/business.json", page.url()))).json();
    assert.deepEqual(Object.values(report.aggregate), [100, 97, 1, 1, 1, 0]);
    {
      const receipt = page.getByRole("link", { name: /Desktop payment evidence/ });
      const receiptPath = await receipt.getAttribute("href");
      const payment = await (await fetch(new URL(receiptPath, page.url()))).json();
      assert.equal(payment.network, "Testnet");
      assert.ok(payment.recipientConfirmations >= 3);
      assert.equal(
        await page.getByRole("link", { name: "Explorer transaction record" }).getAttribute("href"),
        payment.explorer,
      );
    }
    await page.goto(new URL("#verify", page.url()).href);
    await page.reload();
    assert.equal(new URL(page.url()).hash, "#verify");
    await page.locator("#verify").waitFor();
    {
      await page.getByRole("link", { name: "Try scoped authorization" }).click();
      await page.waitForLoadState("load");
      await page.locator("#trust-scenarios").waitFor();
      const checkTrust = async (sample, expected) => {
        await page.locator(`button[data-sample="${sample}"]`).press("Enter");
        const verdict = page.locator("#trust-decision");
        try {
          await verdict.filter({ hasText: expected }).waitFor({ timeout: 5000 });
        } catch {
          throw new Error(
            `Trust sample ${sample} showed: ${await verdict.innerText()}. Page errors: ${errors.join(", ")}`,
          );
        }
      };
      await checkTrust("contact-valid", /^REVIEW/);
      await checkTrust("contact-expired", /^BLOCK.*time window/);
      await checkTrust("device", /^ALLOW/);
      await checkTrust("device", /^BLOCK.*consumed/);
      await checkTrust("wrong-resource", /^BLOCK.*resource/);
      await checkTrust("wrong-domain", /^BLOCK.*application/);
      await checkTrust("changed-device", /^BLOCK.*changed/);
      await checkTrust("wrong-key", /^BLOCK.*key/);
      await checkTrust("expired-device", /^BLOCK.*time window/);
      await checkTrust("contact-as-device", /^BLOCK/);
      await checkTrust("reset", /reset/);
      await checkTrust("device", /^ALLOW/);
    }
    await page.goto(pathToFileURL(path.join(root, "index.html")).href);
    await heading.waitFor();
    await page.locator("#valid-sample").click();
    await page
      .locator("#verdict")
      .filter({ hasText: "Signature verified — wallet trust has not been evaluated" })
      .waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: "Open payment review" }).press("Enter");
    await page.getByRole("heading", { name: "Payment review ready" }).waitFor();
    console.log(
      `PASS ${engine} (${hosted ? "public Pages" : "local"}): journeys, contractor queue, keyboard, eight viewports, section reload and WASM`,
    );
  } finally {
    await app?.close();
    await browser?.close();
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
