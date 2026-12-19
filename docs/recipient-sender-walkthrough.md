# Recipient and sender walkthrough

Two isolated roles on the same computer. The recipient controls a dedicated signing key in a private temporary directory. The sender opens an isolated testnet demo profile. This demonstrates two roles rather than independent devices. In real use the independent channel must establish that the intended recipient supplied the **full address and fingerprint**, separately from the file or QR used for import.

## Quick setup

After building the CLI, run `node scripts/private-contacts/recipient-walkthrough.js "$(mktemp -d)/roles"`. It creates separate recipient-private and sender-import folders, signs a real synthetic update and verifies it offline. Share only the public sender folder. The person playing the recipient supplies the fingerprint separately. This helper is Unix-only because its key generation requires a private local file.

## Recipient

Use the Unix CLI with Node dependencies installed and the native example built.

```sh
cargo build --locked --release --manifest-path native/Cargo.toml --example contact_key
recipient="$(mktemp -d)"
cli=./native/target/release/examples/contact_key
"$cli" keygen "$recipient/private.key" > "$recipient/public.json"
node scripts/private-contacts/contact-key-qr.js "$recipient/public.json" > "$recipient/public-qr.html"
read -r old new unused < <(node scripts/private-contacts/demo.js reference)
expires="$(node -p 'Math.floor(Date.now() / 1000) + 3600')"
"$cli" sign "$recipient/private.key" test alice "$old" "$new" 1 "$expires" "$recipient/update.zcontact"
```

Open `public-qr.html` locally and save a screenshot of the QR. Share the image or the hex public key with the sender, and share the fingerprint through a separate trusted channel. The QR carries only a versioned public key. The fingerprint shown beside it is a reference for the separate conversation. Share `update.zcontact` when the observed registry change is ready. The private key remains in the recipient directory, mode 0600 on Unix. For a local signing check run `contact_key verify <PUBLIC_KEY_HEX> <update.zcontact>`. Delete or securely retain the disposable demonstration key according to your own local policy.

## Sender

Prepare the 100-contact profile from the [recording kit](hackathon-demo.md). Keep the registry on stage A. In Address Book, expand monitored contacts and open Alice’s details. Choose **Pin Bonsai contact signing key**. Import the QR screenshot or manually paste the key. Enter the independently confirmed fingerprint. Import fills only the key and leaves the fingerprint empty. Confirm the pin in the wallet.

Open a named payment review while A is current. In the fixture terminal run `node scripts/private-contacts/demo.js stage '<demo-dir>' changed`. Wait for B and try the previously open review. Verify the signed update in the current payment dialog or Contact Sentinel, compare both full addresses, review privacy, and explicitly accept. Start a fresh payment review. The fixture sends no funds.

For a reproducible invalid-file check, generate `fixture <new-dir>` using the CLI and use its separate public fixture key and matching valid and invalid files instead of the newly generated recipient key. The automated `--signed-updates` check exercises the QR import, separate typed fingerprint, invalid file rejection, verified import, original review cancellation and Send and Quick Send review.
