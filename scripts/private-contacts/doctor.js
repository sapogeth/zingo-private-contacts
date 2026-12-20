const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
function inspect(mode, platform, arch, probe, disk, exists = fs.existsSync) {
  const results = [];
  const record = (check, status, detail, remedy = "") => results.push({ check, status, detail, remedy });
  const tool = (cmd, args, remedy, accept = () => true, optional = false) => {
    const r = probe(cmd, args);
    record(
      [cmd, ...args].join(" "),
      r.ok && accept(r.text) ? "PASS" : optional ? "OPTIONAL" : "BLOCKED",
      r.text.split("\n")[0],
      remedy,
    );
  };
  record(
    "platform",
    ["win32", "darwin", "linux"].includes(platform) && ["arm64", "x64"].includes(arch) ? "PASS" : "WARNING",
    platform + "/" + arch,
  );
  tool("cargo", ["--version"], "Install stable Rust with rustup.");
  tool("rustc", ["--version"], "Install stable Rust with rustup.");
  tool(
    "rustup",
    ["target", "list", "--installed"],
    "rustup target add wasm32-unknown-unknown",
    (s) => s.split(/\s+/).includes("wasm32-unknown-unknown"),
    mode !== "verifier",
  );
  record("free disk", disk < 1 ? "WARNING" : "PASS", disk + " GiB available", "Check available build space.");
  if (mode !== "verifier") {
    const preflight = mode === "preflight";
    const artifact = (check, path, required, remedy) => {
      const present = exists(path);
      record(check, present ? "PASS" : required ? "BLOCKED" : "OPTIONAL", path, remedy);
    };
    artifact(
      "Locked JS dependencies",
      "node_modules/.bin/cargo-cp-artifact" + (platform === "win32" ? ".cmd" : ""),
      !preflight,
      "Run yarn setup from the repository root.",
    );
    artifact(
      "Zcash Names SDK",
      "node_modules/zcashname-sdk/package.json",
      !preflight,
      "Run yarn setup from the repository root before running registry and privacy tests.",
    );
    const electronDir = "node_modules/electron/dist/";
    const executable =
      electronDir +
      (platform === "darwin"
        ? "Electron.app/Contents/MacOS/Electron"
        : platform === "win32"
          ? "electron.exe"
          : "electron");
    artifact("Electron runtime", executable, !preflight, "Run yarn setup to install the pinned Electron runtime.");
    artifact("Generated SES runtime", "public/vendor/ses.umd.min.js", false, "Staged by yarn script:build.");
    artifact("Native addon", "src/native.node", false, "Build with yarn neon.");

    tool("node", ["--version"], "Install Node 22.12 or later.", (s) => {
      const [a, b] = s.replace(/^v/, "").split(".").map(Number);
      return a > 22 || (a === 22 && b >= 12);
    });
    tool("yarn", ["--version"], "Install Yarn Classic 1.22.22.", (s) => s === "1.22.22");
    for (const cmd of ["cmake", "git", platform === "win32" ? "python" : "python3"])
      tool(cmd, ["--version"], "Install " + cmd + " and add it to PATH.");
    if (platform === "darwin") {
      for (const args of [["--find", "clang"], ["--find", "ld"], ["--show-sdk-path"]])
        tool("xcrun", args, "xcode-select --install");
    } else if (platform === "linux") {
      for (const cmd of ["cc", "c++", "ld", "make"]) tool(cmd, ["--version"], "sudo apt-get install build-essential");
      tool("pkg-config", ["--modversion", "openssl"], "sudo apt-get install pkg-config libssl-dev");
      if (exists(executable))
        tool(
          "ldd",
          [executable],
          "Install the missing shared libraries listed by ldd.",
          (s) => !s.includes("not found"),
        );
      else record("Electron shared libraries", "WARNING", "Run again after yarn setup");
    } else if (platform === "win32") {
      for (const cmd of ["cl", "link", "rc"])
        tool(
          "where",
          [cmd],
          "Open an MSVC Developer Command Prompt with Desktop development with C++ and Windows SDK.",
        );
    }
  } else record("Electron and desktop toolchain", "NOT APPLICABLE", "Verifier-only build");
  return results;
}
if (require.main === module) {
  const mode = process.argv.includes("--verifier")
    ? "verifier"
    : process.argv.includes("--preflight")
      ? "preflight"
      : "desktop";
  const run = (cmd, args) => {
    const r = spawnSync(cmd, args, {
      encoding: "utf8",
      timeout: 10000,
      shell: process.platform === "win32" && cmd === "yarn",
    });
    return { ok: r.status === 0, text: [r.stdout, r.stderr, r.error?.message].filter(Boolean).join("\n").trim() };
  };
  const stat = fs.statfsSync(".");
  const checks = inspect(mode, process.platform, process.arch, run, Math.floor((stat.bavail * stat.bsize) / 2 ** 30));
  if (process.argv.includes("--json")) console.log(JSON.stringify({ mode, checks }, null, 2));
  else for (const r of checks) console.log(r.status, r.check, r.detail, r.status === "PASS" ? "" : r.remedy);
  process.exitCode = checks.some((r) => r.status === "BLOCKED") ? 2 : 0;
}
module.exports = { inspect };
