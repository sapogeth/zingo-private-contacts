const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { A, B, C, rows, rpcReply, sentinelRows, MAX } = require("./fixtures");

const SERVER = "https://testnet.zec.rocks:443";

function prepare({ sentinel = false, recovery = false } = {}) {
  const native = require("../../src/native.node");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "zingo-private-contacts-"));
  const walletDir = path.join(root, "wallets");
  const profile = path.join(root, "Zingo PC");
  const storage = path.join(profile, "storage");
  fs.mkdirSync(walletDir, { mode: 0o700 });
  fs.mkdirSync(storage, { recursive: true, mode: 0o700 });
  if (!native.set_wallet_base_dir(walletDir)) throw new Error("Could not isolate the demo wallet");
  const fileName = "private-contacts-test.dat";
  native.init_new(SERVER, "test", "High", 3, fileName);
  native.deinitialize();
  if (recovery) {
    native.init_new(SERVER, "test", "High", 3, "recovery-second-test.dat");
    native.deinitialize();
  }
  fs.writeFileSync(
    path.join(storage, "wallets.json"),
    JSON.stringify([
      {
        id: 1,
        fileName,
        alias: "Private Contacts demo",
        chain_name: "test",
        creationType: "Seed",
        uri: SERVER,
        selection: "list",
        performanceLevel: "High",
      },
    ]),
  );
  fs.writeFileSync(
    path.join(profile, "settings.json"),
    JSON.stringify({
      all: { currentwalletid: 1, serveruri: SERVER, serverchain_name: "test", serverselection: "list" },
    }),
  );
  fs.writeFileSync(
    path.join(profile, "AddressBook.json"),
    JSON.stringify([
      { label: "Alice", address: A, chain: "test", swapChain: "ZEC", znsAlias: "alice.zec" },
      { label: "Bob", address: C, chain: "test", swapChain: "ZEC", znsAlias: "bob.zec" },
    ]),
  );
  fs.writeFileSync(path.join(root, ".private-contacts-demo"), "");
  if (sentinel) fs.writeFileSync(path.join(root, ".sentinel-demo"), "");
  fs.writeFileSync(path.join(root, "registry-state"), "A\n");
  return root;
}

function fixture(root, { port = 38861, rowsForState } = {}) {
  if (!root || !fs.existsSync(path.join(root, ".private-contacts-demo")))
    throw new Error("Use a prepared demo directory.");
  const server = http.createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    console.log(JSON.stringify({ destination: req.headers.host, method: req.method, url: req.url, body }));
    if (req.method !== "POST" || req.url !== "/testnet") return res.writeHead(404).end();
    const state = fs.readFileSync(path.join(root, "registry-state"), "utf8").trim();
    if (state === "offline") return res.writeHead(503).end();
    res.setHeader("Content-Type", "application/json");
    const registrations = rowsForState
      ? rowsForState(state)
      : fs.existsSync(path.join(root, ".sentinel-demo"))
        ? sentinelRows(state)
        : rows(state === "B" ? B : A);
    res.end(JSON.stringify(rpcReply(registrations)));
  });
  return server.listen(port, "127.0.0.1");
}

module.exports = { prepare, fixture };

if (require.main === module) {
  try {
    if (process.argv[2] === "prepare") process.stdout.write(`${prepare()}\n`);
    else if (process.argv[2] === "prepare-sentinel") process.stdout.write(`${prepare({ sentinel: true })}\n`);
    else if (process.argv[2] === "stage") {
      const [, , , root, state] = process.argv;
      if (
        !root ||
        !fs.existsSync(path.join(root, ".sentinel-demo")) ||
        !["A", "changed", "restored", "offline"].includes(state)
      )
        throw new Error("Use stage <sentinel-directory> A|changed|restored|offline.");
      const stage = path.join(root, "registry-state");
      fs.writeFileSync(stage + ".next", state + "\n");
      fs.renameSync(stage + ".next", stage);
    } else if (process.argv[2] === "resolver") {
      fixture(process.argv[3]).on("listening", () =>
        console.log("Synthetic testnet registry listening on 127.0.0.1:38861"),
      );
    } else if (process.argv[2] === "reference") console.log(A, B, C);
    else if (process.argv[2] === "sentinel-reference") console.log(JSON.stringify({ alice: B, max: MAX }));
    else
      throw new Error(
        "Use prepare, prepare-sentinel, resolver <demo-directory>, stage, reference, or sentinel-reference.",
      );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
