const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const commands = [
  [
    "node",
    ["--version"],
    (v) => Number(v.match(/\d+/)?.[0]) >= 22 && (Number(v.match(/\d+/)?.[0]) !== 22 || Number(v.split(".")[1]) >= 12),
  ],
  ["yarn", ["--version"], (v) => v === "1.22.22"],
  ["rustc", ["--version"]],
  ["cargo", ["--version"]],
  ["cmake", ["--version"]],
  [process.platform === "win32" ? "where" : "cc", process.platform === "win32" ? ["cl"] : ["--version"]],
];
for (const [cmd, args, accept] of commands) {
  const r = spawnSync(cmd, args, { encoding: "utf8", shell: process.platform === "win32" && cmd === "yarn" });
  const version = (r.stdout || "").trim().split("\n")[0];
  const ok = r.status === 0 && (!accept || accept(version));
  console.log(ok ? "PASS" : "BLOCKED", cmd, version);
  if (!ok) process.exitCode = 2;
}
const disk = fs.statfsSync(".");
console.log("Available disk (GiB)", Math.floor((disk.bavail * disk.bsize) / 2 ** 30));
console.log(
  "For native builds install Node 22.12+, Yarn Classic 1.22.22, stable Rust and CMake. On Ubuntu install build-essential, pkg-config and libssl-dev. On macOS install Xcode Command Line Tools. On Windows use a Visual Studio Developer Command Prompt with Desktop development with C++.",
);
console.log(
  "Cargo, GitHub and the Yarn registry must be reachable for a cold install. For verifier development add wasm32-unknown-unknown. The hosted demo runs without these tools.",
);
