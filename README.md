# Zingo Private Contacts

**Keep paying the recipient you verified.**

A saved Zcash Name can point to a different address. Zingo Private Contacts remembers observed changes, checks independently signed updates, and flags changes that may make a payment public.

[Interactive demo source](demo/index.html) (serve it locally) · [Offline verification](#6-testing) · [Performance](docs/contact-diversity-benchmark.md) · [Trust and recovery](docs/contact-recovery.md)

**Judge command after setup:** `yarn private-contacts:judge`

![A synthetic Orchard-to-transparent update in the Zingo PC wallet, with a verified signature and a privacy warning](docs/contact-privacy-downgrade.png)

## 1. Team

Ilyas ([@sapogeth](https://github.com/sapogeth)) — project owner and submitter. OpenAI Codex assisted with implementation, testing and documentation.

Zcash Build Weekend Kazakhstan · Category II — Identity, Access & Communication · Integrating Zcash Names into Zingo.

## 2. Project Description

- **Contact Sentinel** compares a shared registry snapshot with independently verified contacts. It remembers an observed interruption across restarts, even when the old address reappears.
- **Bonsai Signed Contact Updates** is an experimental way to authenticate a new address using one previously pinned contact key. An independently confirmed fingerprint establishes the initial key trust. QR and manual entry are available. The user explicitly accepts an eligible update and starts a fresh payment review.
- **Privacy review** explains when a new destination may receive a transparent payment. A shielded-only preference blocks an incompatible update and checks the output pool selected by the native proposal.
- **Business case** demonstrates one organization paying 100 recurring contractors. A legitimate signed update can be reviewed, an unsigned change requires an independent check, and a signed privacy downgrade can be paused. The export contains aggregate counts. [Measured business scenario](demo/data/business.json)

## 3. Zcash Integration

The current JavaScript ZNS SDK already supports cached local lookup. Our integration downloads a bounded shared testnet listing over Nym, stores verified contact state in the wallet, applies migration and privacy rules in Electron main, and checks exact outputs and selected pools in the native ZIP 321 proposal flow. The public-key verifier is the published Bonsai implementation, pinned to `zpq-blake2-160 0.4.0`. Upstream Zingo Labs provides Send, Quick Send, the Address Book, Nym transport and native proposal construction. Zcash Names provides the resolver protocol and SDK. [Measured SDK comparison](docs/zns-sdk-comparison.md) · [Upstream integration](docs/upstream-integration.md)

The resolver receives requests for the shared listing. Searches, saved contact bindings, verification state and signed-file contents stay local to the wallet. A recipient shares a public key and signed file with their sender. The independent fingerprint confirmation takes place through a separate trusted channel. Payment visibility still depends on the output pool. [Privacy and trust assumptions](docs/bonsai-contact-updates.md#trust-and-upgrade-status)

| Evidence | Recorded result |
| --- | --- |
| 100-contractor loopback scenario | 97 unchanged, one eligible signed update, one unverified change, one privacy warning, zero additional resolver queries |
| Current SDK 0.19.0 and Zingo | Zero name-specific requests for the measured synthetic forward-lookups in both |
| Native Bonsai benchmark | 0.129 ms median, 0.145 ms p95 for a single verification on Apple M1 |
| Unique-address monitoring | 27.937 ms p95 to refresh an unchanged 10,000-contact synthetic snapshot |
| Public ZNS testnet over Nym | 22 records in one request in the recorded live read |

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

**Labs.** From the repository root, run `node scripts/private-contacts/privacy-lab.js` and open [local Privacy Lab](http://127.0.0.1:38862/), [SDK comparison](http://127.0.0.1:38862/sdk-comparison) or [Performance Lab](http://127.0.0.1:38862/performance).

<a id="verify-and-measure"></a>
## 6. Testing

```sh
yarn private-contacts:judge
yarn private-contacts:verify
yarn test:run --runInBand --silent
yarn script:build
cargo test --locked --release --manifest-path native/Cargo.toml --lib funded_private_contact_proposal_matches_exact_payment_and_never_broadcasts
```

The judge command runs the published Bonsai vector, production native signed-file checks, and registry, recovery, authorization and privacy tests against a loopback resolver. Expect three Rust tests, 20 Node tests and a successful 100-contractor scenario. It needs the installed dependencies and release artifacts above. It uses no external network. The mock-regtest command verifies a funded local proposal without a broadcast.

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

Run `node scripts/private-contacts-live.js --nym` separately for a real network observation. [Validation scope](docs/testnet-evidence.md)

## 7. Project Limitations

Named payments and signed imports run in testnet. Changes that occur entirely between snapshots are outside the observation window. Resolver correctness, the independent channel, local device integrity and signer control remain assumptions. The application experiment authenticates an update and leaves the underlying Zcash consensus and protection of shielded funds to Zcash. A seed restore does not restore local address trust. A funded public testnet payment and broadcast remain untested. The project has one pinned contact signer and no automated bulk payment path. Multi-approver support is a roadmap item. [Organization and recovery](docs/contact-recovery.md) · [Roadmap and integration scope](docs/bonsai-contact-updates.md#trust-and-upgrade-status)
