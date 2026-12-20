const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { _electron } = require("playwright");

async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zingo-demo-browser-"));
  const entry = path.join(dir, "main.cjs");
  const url = pathToFileURL(path.resolve(__dirname, "../../demo/index.html")).href;
  fs.writeFileSync(
    entry,
    `const { app, BrowserWindow } = require("electron");
    app.whenReady().then(() => new BrowserWindow({ width: 1120, height: 820, show: false,
      webPreferences: { sandbox: true, contextIsolation: true } }).loadURL(${JSON.stringify(url)}));`,
  );
  let app;
  try {
    app = await _electron.launch({
      executablePath: require("electron"),
      args: [entry, `--user-data-dir=${dir}/profile`],
    });
    const page = await app.firstWindow();
    await page.getByRole("heading", { name: "Same name. Different address. Should you still pay?" }).waitFor();
    for (const width of [1120, 375]) {
      await page.setViewportSize({ width, height: 820 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.getByRole("button", { name: "One recurring contact" }).click();
      const count = async () => page.locator("#position").textContent();
      assert.match(await count(), /Step 1 of 9/);
      for (let index = 0; index < 8; index++) await page.locator("#next").press("Enter");
      assert.match(await count(), /Step 9 of 9/);
      assert.equal(await page.locator("#next").isEnabled(), false);
      await page.getByRole("button", { name: "Restart" }).press("Enter");
      assert.match(await count(), /Step 1 of 9/);
      await page.getByRole("button", { name: "100 contractors" }).click();
      await page.locator("#next").press("Enter");
      await page.locator("#next").press("Enter");
      assert.deepEqual(await page.locator("#outcome dd").allTextContents(), ["100", "97", "1", "1", "1", "0"]);
      if (process.env.DEMO_SCREENSHOT)
        await page.screenshot({ path: `${process.env.DEMO_SCREENSHOT}-${width}.png`, fullPage: true });
      await page.getByRole("button", { name: "Testnet and Mainnet" }).press("Enter");
      await page.locator("#next").press("Enter");
      await page.getByRole("heading", { name: "Registry connection unavailable" }).waitFor();
      await page.locator("#next").press("Enter");
      await page.getByRole("heading", { name: "Mainnet starts with separate trust" }).waitFor();
      await page.locator("#next").press("Enter");
      assert.equal(await page.locator("#outcome dd").textContent(), "Mainnet proposal preview");
    }
    console.log("PASS Chromium desktop and mobile, guided scenarios, keyboard, restart, aggregate");
  } finally {
    await app?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
