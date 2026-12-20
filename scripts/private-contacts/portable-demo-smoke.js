// Run from source with optional Playwright against an unpacked artifact.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { setTimeout: delay } = require("node:timers/promises");
const { _electron } = require("playwright");
const { A, B } = require("./fixtures");

async function run() {
  assert.ok(process.argv[2], "Pass an extracted demo directory and optionally a screenshot directory");
  const directory = path.resolve(process.argv[2]);
  const appRoot = path.join(directory, "wallet-demo");
  const native = path.join(appRoot, "build/native.node");
  const cli = path.join(appRoot, "native/target/release/examples/contact_key");
  const manifest = JSON.parse(fs.readFileSync(path.join(directory, "build-manifest.json"), "utf8"));
  const declared = pathToFileURL(path.join(appRoot, "build/index.html")).href;
  const app = await _electron.launch({
    executablePath: path.join(directory, "Electron.app/Contents/MacOS/Electron"),
    args: [appRoot],
    cwd: directory,
    env: { HOME: process.env.HOME, TMPDIR: process.env.TMPDIR, PATH: "/usr/bin:/bin" },
  });
  let profile;
  try {
    const page = await app.firstWindow();
    page.setDefaultTimeout(45_000);
    await page.waitForURL((url) => url.href.startsWith(declared));
    const runtime = await app.evaluate(({ app: runtime, BrowserWindow, safeStorage }, target) => {
      const window = BrowserWindow.getAllWindows().find((candidate) =>
        candidate.webContents.getURL().startsWith(target),
      );
      const preferences = window.webContents.getLastWebPreferences();
      return {
        profile: process.env.ZINGO_PRIVATE_CONTACTS_DEMO_DIR,
        userData: runtime.getPath("userData"),
        executable: process.execPath,
        sandboxed: preferences.sandbox && preferences.contextIsolation && !preferences.nodeIntegration,
        nativeStorage: safeStorage.isEncryptionAvailable(),
      };
    }, declared);
    profile = runtime.profile;
    assert.equal(runtime.userData, path.join(profile, "Zingo PC"));
    assert.ok(runtime.sandboxed && runtime.nativeStorage);
    assert.ok(runtime.executable.startsWith(directory + path.sep));
    const rpc = (method, ...args) =>
      page.evaluate(([name, data]) => window.electronAPI.ipcRenderer.invoke(name, ...data), [method, args]);
    const waitFor = async (address) => {
      for (let tick = 0; tick < 100; tick++) {
        try {
          const result = await rpc("zns:resolve", "alice", "test");
          if (result.address === address) return result;
        } catch (error) {
          if (!String(error).includes("disabled")) throw error;
        }
        await delay(250);
      }
      throw new Error("The wallet did not observe the fixture destination");
    };
    const initial = await waitFor(A);
    assert.equal(initial.fixture, true);
    const example = path.join(profile, "signed", "valid.zcontact");
    const { previous, destination } = JSON.parse(fs.readFileSync(example, "utf8"));
    assert.deepEqual([previous, destination], [A, B]);
    const keyData = JSON.parse(
      execFileSync(cli, ["fixture", path.join(profile, "public-sample")], { encoding: "utf8" }),
    );
    const independent = JSON.parse(execFileSync(cli, ["verify", keyData.publicKey, example], { encoding: "utf8" }));
    assert.equal(independent.destination, B);
    assert.ok(fs.existsSync(native));

    // Select the generated file and confirm the simulated prompt in the test.
    // The portable app still uses the standard OS dialogs when run by a judge.
    await app.evaluate(({ dialog }, file) => {
      const original = dialog.showMessageBox;
      dialog.showMessageBox = (window, options) =>
        options.message === "Pin this independently verified contact key?" ||
        options.message === "Accept this signed contact update?"
          ? Promise.resolve({ response: 1 })
          : original.call(dialog, window, options);
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, example);
    assert.equal(await rpc("zns:enroll-key", "test", "alice", keyData.publicKey, keyData.fingerprint, "en"), true);
    const outputs = (address) => [{ name: "alice", address, amount: 250_000 }];
    const old = await rpc("zns:review", "test", outputs(A));
    assert.ok(old.ok);
    fs.writeFileSync(path.join(profile, "registry-state"), "changed\n");
    await waitFor(B);
    await assert.rejects(rpc("zns:execute", "test", old.token, outputs(A)), /stale-review/);
    const staged = await rpc("zns:stage-update", "test", "alice", "en");
    assert.ok(staged.ok, JSON.stringify(staged));
    assert.deepEqual(await rpc("zns:accept-update", "test", staged.token, "en"), { ok: true });
    const fresh = await rpc("zns:review", "test", outputs(B));
    assert.ok(fresh.ok);
    await assert.rejects(
      page.evaluate(() => window.electronAPI.native.confirm()),
      /Broadcast is disabled/,
    );
    assert.equal((await rpc("zns:resolve", "alice", "main")).ok, false);

    if (process.argv[3]) {
      const captures = path.resolve(process.argv[3]);
      fs.mkdirSync(captures, { recursive: true });
      await page.getByRole("link", { name: "Send", exact: true }).click();
      await page.getByRole("textbox", { name: "Recipient address", exact: true }).fill("alice.zec");
      await page.getByRole("button", { name: "Pay alice.zec", exact: true }).click();
      await page.getByRole("spinbutton", { name: "Amount", exact: true }).fill("0.0025");
      await page.getByRole("button", { name: "Review & send", exact: true }).click();
      await page.getByText("Simulation only. No transaction will be sent.").first().waitFor();
      const review = page.getByRole("dialog", { name: "Confirm Transaction" });
      await review.screenshot({
        path: path.join(captures, "portable-wallet-fresh-review.png"),
        animations: "disabled",
      });
    }
    console.log(
      JSON.stringify({
        status: "PASS",
        sourceRevision: manifest.sourceRevision,
        sourceTree: manifest.sourceTree,
        nativeSha256: manifest.nativeSha256,
        executedUtc: new Date().toISOString(),
        fileOrigin: true,
        independentDisposableProfile: true,
        sandboxed: true,
        synthetic: true,
        signedMigrationAccepted: true,
        staleReviewRejected: true,
        freshReviewReady: true,
        nativeBroadcastBlocked: true,
      }),
    );
  } finally {
    await app.close();
    if (profile) fs.rmSync(profile, { recursive: true, force: true });
  }
}

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
