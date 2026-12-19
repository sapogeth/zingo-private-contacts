const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { cli } = require("./business-scenario");
const { exportPublicQr } = require("./contact-key-qr");
const { A, B } = require("./fixtures");

async function main(output) {
  if (!output) throw new Error("Pass a new directory for temporary synthetic testnet files.");
  const root = path.resolve(output);
  fs.mkdirSync(root, { mode: 0o700 });
  const recipient = path.join(root, "recipient-private");
  const sender = path.join(root, "sender-import");
  fs.mkdirSync(recipient, { mode: 0o700 });
  fs.mkdirSync(sender, { mode: 0o700 });
  const secret = path.join(recipient, "dedicated.key");
  const publicPath = path.join(sender, "public.json");
  const updatePath = path.join(sender, "alice-update.zcontact");
  const expiry = String(Math.floor(Date.now() / 1_000) + 3_600);
  const publicExport = execFileSync(cli, ["keygen", secret], { encoding: "utf8" });
  fs.writeFileSync(publicPath, publicExport, { flag: "wx" });
  fs.writeFileSync(path.join(sender, "public-qr.html"), await exportPublicQr(publicPath), { flag: "wx" });
  execFileSync(cli, ["sign", secret, "test", "alice", A, B, "1", expiry, updatePath]);
  const { publicKey, fingerprint } = JSON.parse(publicExport);
  const result = JSON.parse(execFileSync(cli, ["verify", publicKey, updatePath], { encoding: "utf8" }));
  assert.equal(result.keyId, fingerprint);
  assert.equal(result.previous, A);
  assert.equal(result.destination, B);
  assert.equal(result.network, "test");
  console.log(
    JSON.stringify({
      status: "PASS",
      provenance: "Two synthetic roles on one device",
      senderFiles: sender,
      recipientPrivateDirectory: recipient,
    }),
  );
}
main(process.argv[2]).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
