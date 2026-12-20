# Bonsai Signed Contact Updates

Zingo can pin a recipient's dedicated signing key and use it to authenticate a Zcash Name destination change. This is an experimental application protocol for contact continuity. The wallet uses complete Nym-delivered snapshots on Testnet and opt-in Mainnet. Mainnet named-payment broadcasting is disabled. [Mainnet readiness](mainnet-readiness.md)

## Wallet workflow

1. Independently verify the recipient's current address. In the Address Book, open their Sentinel details and choose **Pin Bonsai contact signing key**. Enter their exported public key and the full SHA-256 fingerprint supplied through an independent trusted channel. Main checks the fingerprint and asks for confirmation.
2. When the complete current snapshot points to a different address, choose **Verify signed update** in the contact details or named payment flow. Select a local `.zcontact` file. The Rust worker verifies it with the key already pinned to this wallet, network and contact.
3. Check the full old and new addresses. Accept explicitly in the wallet confirmation. The wallet rechecks the registry revision, scope, address pair, pinned key, time, sequence and preference immediately before writing the new protected binding. Before this write, the saved destination is unchanged. A successful write invalidates the previous payment review.
4. Start a new Send or Quick Send review. The signed update grants no broadcast authority. Independent address verification also remains available, including when recovering a lost contact key. Replacement is a separate fingerprint confirmation.

The verifier accepts one pending import at a time. The review lasts at most two minutes and belongs to the requesting window and wallet session. The contact's sequence floor survives restart, manual verification, and explicit key replacement. After replacement, the recipient must start above the last accepted sequence. Removing the saved verification also removes the pinned key and sequence floor. A wallet backup that restores old preferences can restore an old floor, so re-establish the current address, key and sequence independently after recovery.

## Exact version 1 format

The file is a UTF-8 JSON object of at most **18,000 bytes**, with no BOM, duplicate keys or unknown fields. JSON field order and surrounding whitespace are immaterial. Integers are positive when required and bounded to JavaScript’s exact integer range. Hex fields use lowercase ASCII and contain exactly the stated number of characters.

| Field | Value |
| --- | --- |
| `version` | Integer `1` |
| `recordType` | `address-update` |
| `algorithm` | `bonsai` |
| `revision` | `0.4.0` |
| `network` | `test` or `main` in the format and offline CLI. The current wallet path accepts `test`. |
| `name` | 1–62 ASCII lowercase letters or digits, without suffix |
| `previous`, `destination` | Distinct canonical Zcash address encodings, of the stated network, at most 512 ASCII bytes each |
| `keyId` | 64 hex characters encoding the SHA-256 digest of the pinned 40-byte public key |
| `sequence` | Integer 1 through 2⁵³−1, strictly above the contact's stored floor |
| `issuedAt`, `expiresAt` | Unix seconds, expiry after issuance by at most 30 days. Acceptance requires `issuedAt ≤ now < expiresAt`. |
| `signature` | 15,624 hex characters encoding a 7,812-byte signature |

The signing context passed to the library is ASCII `ZingoPrivateContacts/AddressUpdate/v1`. The signed message is the single byte version followed by the seven UTF-8 strings `recordType`, `algorithm`, `revision`, `network`, `name`, `previous`, `destination` in that order. Each string is prefixed by its unsigned two-byte big-endian byte length. Append the 32 decoded key identifier bytes, then `sequence`, `issuedAt` and `expiresAt` as unsigned eight-byte big-endian integers. The signature and JSON presentation are excluded. Key identification uses standard SHA-256. Signing and verification call the unmodified published Bonsai API.

Import uses a bounded local file picker. The size exceeds ordinary shielded memo capacity. No secret signing material enters Electron.

## Dedicated key CLI

Build the example once. Generate keys only in a private directory. Keep its protected file separate from any wallet seed, spending key, viewing key or ZNS credentials.

```sh
cargo build --locked --release --manifest-path native/Cargo.toml --example contact_key
cli=./native/target/release/examples/contact_key
key_dir="$(mktemp -d)"
"$cli" keygen "$key_dir/recipient.key"
"$cli" public "$key_dir/recipient.key"
"$cli" sign "$key_dir/recipient.key" test alice "$OLD_TESTNET_ADDRESS" "$NEW_TESTNET_ADDRESS" 1 "$EXPIRY_UNIX_SECONDS" "$key_dir/update.zcontact"
"$cli" verify "$PINNED_PUBLIC_KEY_HEX" "$key_dir/update.zcontact"
```

The CLI uses OS randomness and the Bonsai regular profile. On Unix it creates a new key file with mode 0600, refuses to overwrite it and refuses to read one with group or world permissions. The seed bytes are kept in a local file and zeroized in memory when no longer needed. Protect the file with your usual device encryption and backup controls. This prototype has no keychain exporter or hardware signer. The offline `verify` command authenticates the signed payload. The wallet separately checks the current registry, sequence and time. `fixture` creates public test updates with a publicly known fixture key. Use those updates only in a synthetic profile.

## Privacy and migration

The receiver decoder is the pinned Zcash implementation. The app distinguishes legacy transparent, PQ transparent receiver, Sapling, Unified Address and unknown or unsupported capabilities. Entries with unknown capabilities and height-limited destinations are paused in the signed-import path. A Sapling-only destination is also paused for signed import under the current NU8 wallet policy. The wallet makes a separate privacy judgment when a shielded destination changes to a transparent one or gains a transparent receiver option. The warning explains possible public disclosure of destination and amount. The same downgrade check applies to manual verification of a changed saved address.

A contact can require shielded payments. Main blocks an import without a supported Orchard receiver when that policy is active. The wallet separately checks the native proposal's actual output pool at review and execution. A Unified Address's advertised receivers alone establish availability, not selection. Ordinary explicit-address payments follow the existing wallet path.

The local Migration Assistant shows verified-state counts, address changes, pinned keys, reviewed imports and capability-based counts. The privacy count uses stored known prior capabilities. A legacy binding without that metadata still receives a direct native comparison when the user reviews the change. The assistant reads no balances, adds no resolver requests and follows Discreet Mode. Its aggregate IPC fields have no names, wallet identifiers or addresses.

## Trust and upgrade status

Verify the initial fingerprint independently and protect the contact key and wallet device. A signature authenticates the pinned key's approval of the address change. It cannot establish legal identity, ZNS ownership, control of the target address, or confidentiality of the payment. Registry accuracy and completeness remain external assumptions. A change entirely between accepted snapshots is invisible. Acceptance depends on the local clock. There has been no independent security audit of this application protocol. The published Bonsai implementation's own README asks for further review. [Bonsai repository](https://github.com/valargroup/bonsai) · [Pinned release](https://crates.io/crates/zpq-blake2-160/0.4.0)

NU8 activated on public testnet and on mainnet at block 3,685,000. ZIPs 273 and 274 describe transparent functionality. The application experiment works independently of consensus and does not change the protection of existing shielded funds. The locked native stack uses `zcash_address 0.15.1`, `zcash_keys 0.18.1`, `zcash_client_backend 0.26.0` and Zingolib revision `a71bd053d4d5d177d787066d9abaf2552ec1753d`. [Foundation activation announcement](https://zfnd.org/nu8-is-live-post-quantum-signatures-arrive-on-zcash-mainnet) · [ZIP 280](https://zips.z.cash/zip-0280) · [ZIP 273](https://zips.z.cash/zip-0273) · [ZIP 274](https://zips.z.cash/zip-0274)

ZIP 316 Revision 0 and ZIP 321 are active specifications. ZIP 316 Revision 2 is listed as draft. The decoder reports what the current wallet understands and the proposal remains the authority for selected outputs. [ZIP 316](https://zips.z.cash/zip-0316) · [ZIP 321](https://zips.z.cash/zip-0321)

NU9 is a proposal to protect newly made Ironwood payments against future decryption. NU10 shielded receiver and other post-quantum designs are development work. A later wallet release can incorporate official capabilities when protocol and wallet APIs settle. A reusable contact continuity module is the long-term goal. [NU9 proposal](https://github.com/zcash/pqzcash/issues/28) · [Draft ZIP work](https://github.com/zcash/zips/pull/1499) · [NU10 shielded pool issue](https://github.com/zcash/zips/issues/1513) · [NU10 deployment tracker](https://github.com/zcash/zips/issues/1514)
