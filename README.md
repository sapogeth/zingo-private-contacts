# Zingo Private Contacts

**Same name. Different address. Should you still pay?**

A saved Zcash Name can point to a different address. Zingo remembers observed changes, verifies independently signed updates, and pauses reviews that violate your shielded-only preference. Keep paying the recipient you verified.

[Interactive demo setup](#5-running-the-project) · [Judge guide](docs/judge-guide.md) · [Live network evidence](docs/mainnet-evidence.md) · [Limits](docs/limitations.md)

**Judge command after setup:** `yarn private-contacts:judge`

**Networks.** Testnet supports the full named wallet flow. Mainnet is opt-in for shared Nym reads, contact checks and proposal preview, with named broadcasting disabled. The live checks cover registry reads on both networks. Ilyas (@sapogeth) is the project owner. OpenAI Codex assisted with implementation, tests and documentation.

![A synthetic Orchard-to-transparent update in the Zingo PC wallet, with a verified signature and a privacy warning](docs/contact-privacy-downgrade.png)

## 1. Team

Ilyas ([@sapogeth](https://github.com/sapogeth)) — project owner and submitter. OpenAI Codex assisted with implementation, testing and documentation.

Zcash Build Weekend Kazakhstan · Category II — Identity, Access & Communication · Integrating Zcash Names into Zingo.

[Repository license](LICENSE) · [Native crate license declaration](native/Cargo.toml)

## 2. Project Description

- **Contact Sentinel** compares a shared registry snapshot with independently verified contacts. It remembers an observed interruption across restarts, even when the old address reappears.
- **Bonsai Signed Contact Updates** is an experimental way to authenticate a new address using one previously pinned contact key. An independently confirmed fingerprint establishes the initial key trust. QR and manual entry are available. The user explicitly accepts an eligible update and starts a fresh payment review.
- **Privacy review** explains when a new destination may receive a transparent payment. A shielded-only preference blocks an incompatible update and checks the output pool selected by the native proposal.
- **Business case** demonstrates one organization paying 100 recurring contractors. A legitimate signed update can be reviewed, an unsigned change requires an independent check, and a signed privacy downgrade can be paused. The export contains aggregate counts. [Measured business scenario](demo/data/business.json)

## 3. Zcash Integration

The current JavaScript ZNS SDK already supports cached local lookup. Our integration downloads a bounded shared listing over Nym for the active wallet network, preserves verified contact state, applies migration and privacy rules in Electron main, and checks exact outputs and selected pools in the native ZIP 321 proposal flow. Experimental post-quantum authentication for contact updates uses the published Bonsai implementation pinned to `zpq-blake2-160 0.4.0`. Upstream Zingo Labs provides Send, Quick Send, the Address Book, Nym transport and native proposal construction. Zcash Names provides the resolver protocol and SDK. [Measured SDK comparison](docs/zns-sdk-comparison.md) · [Architecture](docs/architecture.md) · [Upstream integration](docs/upstream-integration.md)

The resolver receives requests for the shared listing. Searches, saved contact bindings, verification state and signed-file contents stay local to the wallet. A recipient shares a public key and signed file with their sender. The independent fingerprint confirmation takes place through a separate trusted channel. Payment visibility still depends on the output pool. [Privacy and trust assumptions](docs/bonsai-contact-updates.md#trust-and-upgrade-status)

| Evidence | Recorded result |
| --- | --- |
| 100-contractor loopback scenario | 97 unchanged, one eligible signed update, one unverified change, one privacy warning, zero additional resolver queries |
| Current SDK 0.19.0 and Zingo | Zero name-specific requests for the measured synthetic forward-lookups in both |
| Native Bonsai benchmark | 0.129 ms median, 0.145 ms p95 for a single verification on Apple M1 |
| Unique-address monitoring | 27.937 ms p95 to refresh an unchanged 10,000-contact synthetic snapshot |
| Public ZNS over Nym | 439 Mainnet records and 27 Testnet records, one shared request per complete response |

[Benchmark scope and samples](docs/contact-diversity-benchmark.md) · [Testnet and mock-regtest evidence](docs/testnet-evidence.md)

<a id="install-from-a-clean-checkout"></a>
## 4. Installation

Use Node 22.12 or newer, Yarn Classic, stable Rust, CMake and the platform’s native build tools. Install Yarn with `npm install --global yarn@1.22.22` if needed. Use the exact submitted Git commit before installing the locked dependencies.

```sh
git clone https://github.com/sapogeth/zingo-private-contacts.git
cd zingo-private-contacts
yarn setup
yarn neon
cargo build --locked --release --manifest-path native/Cargo.toml --example contact_key
```

<a id="reproduce-the-demo"></a>
## 5. Running the Project

**Browser demo.** No wallet or build is needed. Serve only the standalone `demo/` directory, then open [the local demo](http://127.0.0.1:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory demo
```

The site can be deployed as an ordinary static folder. For GitHub Pages, upload only the contents of `demo/` as the static artifact. For Vercel, choose `demo` as the project root, use the Other preset, leave the build command empty and serve that directory. Its actions are labeled simulations and the charts link to recorded evidence. No external site has been deployed for this revision.

**Wallet demo.** The [recording kit](docs/hackathon-demo.md#wallet-recording-setup) includes isolated testnet profile commands, stages for 100 contacts and a dry-run payment. The [recipient/sender walkthrough](docs/recipient-sender-walkthrough.md) shows offline key creation, QR export and independent enrollment. Do not use a personal wallet.

**Mainnet opt-in.** Start the disposable wallet with `ZINGO_PRIVATE_CONTACTS_MAINNET=1 yarn start:prod`. Test the registry directly using `yarn private-contacts:mainnet-check`, which uses Nym and requires no wallet. [Capability matrix and commands](docs/mainnet-readiness.md)

**Labs.** From the repository root, run `node scripts/private-contacts/privacy-lab.js` and open [local Privacy Lab](http://127.0.0.1:38862/), [SDK comparison](http://127.0.0.1:38862/sdk-comparison) or [Performance Lab](http://127.0.0.1:38862/performance).

<a id="verify-and-measure"></a>
## 6. Testing

```sh
yarn private-contacts:judge
yarn private-contacts:verify
yarn private-contacts:mainnet-check
yarn private-contacts:benchmark
yarn test:run --runInBand --silent
yarn script:build
cargo test --locked --release --manifest-path native/Cargo.toml --lib funded_private_contact_proposal_matches_exact_payment_and_never_broadcasts
```

The judge command exercises the published Bonsai vector, native signed-file checks, network isolation, a funded local mock-regtest proposal and the 100-contractor workflow. It uses loopback services and the release artifacts above. Live checks run separately. [Reproduction and interpretation](docs/judge-guide.md)

For the optional browser and Electron checks, install Playwright in an isolated directory after building the renderer.

```sh
qa="$(mktemp -d)"
npm install --prefix "$qa" --no-save playwright@1.45.3
export NODE_PATH="$qa/node_modules"
node scripts/private-contacts/demo-smoke.js
node scripts/private-contacts/ui-test.js --signed-updates
node scripts/private-contacts/ui-test.js --privacy-downgrade
node scripts/private-contacts/ui-test.js --recovery
```

Run `yarn --silent private-contacts:mainnet-check --testnet --warm --json` for the live Testnet check. [Live Testnet rehearsal](docs/live-testnet-walkthrough.md) · [Validation scope](docs/testnet-evidence.md)

## 7. Project Limitations

Mainnet named previews require opt-in, and named execution is disabled on that network. A funded public Testnet payment and funded Mainnet proposal remain unverified. Changes between snapshots are outside the observation window. A seed restore cannot recreate local trust. The experiment uses one independently pinned signer per contact, and operators approve each change explicitly. [Limitations](docs/limitations.md) · [Recovery](docs/contact-recovery.md) · [Trust model](docs/trust-model.md)
