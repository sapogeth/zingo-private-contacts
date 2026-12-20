const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { A, B, C, rows, rpcReply, sentinelRows, MAX } = require("./fixtures");

const SERVER = "https://testnet.zec.rocks:443";

function prepare({
  sentinel = false,
  recovery = false,
  mainnet = false,
  livePayment = false,
  reserveFundedCopy = false,
} = {}) {
  if (reserveFundedCopy && (!livePayment || mainnet || recovery || sentinel))
    throw new Error("Only a dedicated Testnet preview may reserve a wallet path");
  const native = require("../../src/native.node");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "zingo-private-contacts-"));
  const walletDir = path.join(root, "wallets");
  const profile = path.join(root, "Zingo PC");
  const storage = path.join(profile, "storage");
  fs.mkdirSync(walletDir, { mode: 0o700 });
  fs.mkdirSync(storage, { recursive: true, mode: 0o700 });
  if (!native.set_wallet_base_dir(walletDir)) throw new Error("Could not isolate the demo wallet");
  const fileName = mainnet ? "private-contacts-main.dat" : "private-contacts-test.dat";
  const chain = mainnet ? "main" : "test";
  const uri = mainnet ? "" : SERVER;
  const selection = mainnet ? "custom" : "list";
  // A new wallet can asynchronously save over a restored wallet at the same path.
  // Never create a placeholder client for a funded rehearsal.
  if (reserveFundedCopy) {
    fs.mkdirSync(path.join(walletDir, "testnet3"), { mode: 0o700 });
  } else if (mainnet) {
    // Public BIP39 test vector; use isolated offline files only.
    const mnemonic = `${"abandon ".repeat(11)}about`;
    native.init_from_seed(mnemonic, 419200, "", "main", "High", 3, fileName);
    native.deinitialize();
    native.init_from_seed(mnemonic, 419200, "", "test", "High", 3, "network-switch-test.dat");
  } else native.init_new(SERVER, "test", "High", 3, fileName);
  if (!reserveFundedCopy) native.deinitialize();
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
        alias: livePayment ? "Isolated TAZ rehearsal" : "Private Contacts demo",
        chain_name: chain,
        creationType: "Seed",
        uri,
        selection,
        performanceLevel: "High",
      },
    ]),
  );
  fs.writeFileSync(
    path.join(profile, "settings.json"),
    JSON.stringify({
      all: { currentwalletid: 1, serveruri: uri, serverchain_name: chain, serverselection: selection },
    }),
  );
  fs.writeFileSync(
    path.join(profile, "AddressBook.json"),
    JSON.stringify(
      livePayment
        ? []
        : [
            { label: "Alice", address: A, chain: "test", swapChain: "ZEC", znsAlias: "alice.zec" },
            { label: "Bob", address: C, chain: "test", swapChain: "ZEC", znsAlias: "bob.zec" },
          ],
    ),
  );
  fs.writeFileSync(path.join(root, ".private-contacts-demo"), "");
  if (livePayment) fs.writeFileSync(path.join(root, ".testnet-payment-rehearsal"), "");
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
    else if (process.argv[2] === "prepare-live-payment") process.stdout.write(`${prepare({ livePayment: true })}\n`);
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
