const fs = require("node:fs");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { QRCodeSVG } = require("qrcode.react");
const { keyId } = require("../../public/signedContactUpdates");

async function exportPublicQr(pathname) {
  if (!pathname) throw new Error("Pass the public JSON export from contact_key public.");
  const stat = fs.statSync(pathname);
  if (!stat.isFile() || stat.size > 4096) throw new Error("Invalid public key file.");
  let publicExport;
  try {
    publicExport = JSON.parse(fs.readFileSync(pathname, "utf8"));
  } catch {
    throw new Error("Expected a public JSON export from contact_key public.");
  }
  const publicKey = publicExport?.publicKey;
  const fingerprint = await keyId(publicKey);
  if (!fingerprint) throw new Error("Expected an 80-character public key in publicKey.");
  const qr = renderToStaticMarkup(
    React.createElement(QRCodeSVG, {
      value: `zingo-contact-key:v1:bonsai:0.4.0:${publicKey}`,
      size: 288,
      marginSize: 4,
      level: "M",
      title: "Zingo contact public key",
    }),
  );
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Zingo contact key</title><main>
<h1>Contact public key</h1>${qr}
<h2>SHA-256 fingerprint</h2><p><code>${fingerprint.match(/.{8}/g).join(" ")}</code></p>
<p>Share the QR image with your sender. Confirm the full fingerprint through a separate trusted channel.</p></main></html>`;
}
if (require.main === module)
  exportPublicQr(process.argv[2])
    .then(console.log)
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
module.exports = { exportPublicQr };
