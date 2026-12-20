# Check a signed address change

Open [the demo source](../demo/index.html) from a downloaded archive in a current Chromium browser. Choose **Verify a signed update**. Use **Valid update**, **Changed data**, **Different key**, then **Expired update**. These run the local verifier with a fixed teaching clock of 20 December 2026 at noon UTC. The examples are synthetic and their signing seeds are public test fixtures. Never enroll them. A downloaded sample checked as your own file uses the device clock and can expire.

## Two people, two decisions

1. **Recipient** — Create a dedicated key away from the wallet. Send only the public key or its QR and the public signed update. [Generate both roles locally](recipient-sender-walkthrough.md). For a one-command Unix exercise after the CLI build, run `node scripts/private-contacts/recipient-walkthrough.js "$(mktemp -d)/roles"`. Keep the private directory offline.
2. **Sender** — Check the whole original address and compare the full fingerprint over an independent channel, such as a call to a number already known. In Zingo, enroll the public key only after that check. The QR alone establishes no trust. If the key is lost, independently recheck the destination and replacement fingerprint. The existing sequence floor survives a replacement. Manual address verification remains available. [Recovery](contact-recovery.md)
3. **Inspect** — Choose the public .zcontact and paste the independently obtained 80-character public key. A match authenticates the signed bytes under that key. It cannot establish a person's identity, name ownership or access to the destination. An expired update can still have a valid signature. Use the wallet to check continuity, current registry agreement, the sequence floor, wallet receiver support and privacy. Approve the update separately, then start a fresh payment review.

## Reproduce the verifier

The [shared Rust module](../native/src/contact_update/wire.rs) rejects oversized or malformed records and uses the original context and pinned Bonsai 0.4.0 public API. The desktop passes addresses through Zingolib. The browser checks canonical encoding, supported address families and network with zcash_address. It deliberately lacks Zingolib spending capabilities. Its disposable worker has no WASM imports or signing feature. The lazy bundle includes compiled public verification code and synthetic public inputs so it works offline. The page blocks outbound connections with CSP. A compromised web host could replace a served verifier. Use reviewed local sources for sensitive data.

```sh
rustup target add wasm32-unknown-unknown
cargo build --locked --release --target wasm32-unknown-unknown --manifest-path verifier/Cargo.toml
cargo tree --locked --manifest-path verifier/Cargo.toml -e features
node scripts/private-contacts/bundle-verifier.js
cargo build --locked --release --manifest-path native/Cargo.toml --example contact_key
node scripts/private-contacts/verifier-check.js
native/target/release/examples/contact_key browser-fixture "$(mktemp -d)/samples"
```

The CLI verifies signed content and returns timestamps. Apply clock policy separately. The wallet adds application policy. Compare generated examples against [public inputs](../demo/examples) and review the bundled change before release. Rust toolchain differences may change binary output. The native published vector uses an empty context. Domain separation is tested in [Rust](../native/src/contact_update/tests.rs).

## Protocol scope · 20 December 2026

The [Foundation activation report](https://zfnd.org/nu8-is-live-post-quantum-signatures-arrive-on-zcash-mainnet/) records NU8 at Mainnet block 3,685,000 with opt-in post-quantum transparent outputs. The [earlier update](https://zfnd.org/nu8-update/) gives planning context. The published [ZIP 273](https://zips.z.cash/zip-0273) and [ZIP 274](https://zips.z.cash/zip-0274) pages still carry draft labels. [ZIP 280](https://zips.z.cash/zip-0280) is a draft. [ZIP 316](https://zips.z.cash/zip-0316) has distinct revision statuses and [ZIP 321](https://zips.z.cash/zip-0321) describes payment requests. Consult the [ZIP repository](https://github.com/zcash/zips) for revisions and [PQ Zcash](https://github.com/zcash/pqzcash) for development work.

This experiment uses [Bonsai](https://github.com/valargroup/bonsai) for off-chain contact changes. It changes no consensus rules, spending keys or shielded transaction protections. Receiver availability depends on [Zingolib](https://github.com/zingolabs/zingolib) and [Zingo PC](https://github.com/zingolabs/zingo-pc). [ZNS](https://github.com/zcashme/ZNS) already supports cached resolution. This contribution adds local continuity and approval policy around shared Nym reads. There is no upstream endorsement, independent audit or committed 2027 activation schedule.
