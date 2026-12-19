# Zingo Private Contacts

**Know when your recipients change, without revealing who you monitor.**

A saved Zcash Name can point to a new destination while keeping the same name. Zingo Private Contacts helps users keep paying the intended recipient as address and receiver capabilities evolve. The wallet combines private name resolution, persistent monitoring and experimental Bonsai-signed address updates.

Zcash Build Weekend Kazakhstan · Identity, Access & Communication · Integrating Zcash Names into Zingo

- **Private Resolve.** Resolve testnet names locally from a shared listing fetched over Nym. Name lookup and contact monitoring add zero requests to that schedule.
- **Contact Sentinel.** The Address Book prioritizes saved verifications that need attention. The Dashboard shows a compact summary. If an observed address change later reverses, the contact still needs independent verification.
- **Bonsai Signed Contact Updates.** Independently pin a dedicated contact key, verify a local signed file and explicitly accept the destination change. The wallet warns about privacy downgrades and can require a shielded output.
- **Verified Payments.** Send and Quick Send share a one-use review enforced in Electron main. The native wallet compares the actual ZIP-321 proposal with the reviewed outputs and fee.
- **Privacy Lab and Performance Lab.** A local companion compares observed resolver traffic and shows recorded cryptographic and application timings.

![Contact Sentinel in the Address Book of an isolated synthetic testnet profile](docs/contact-sentinel.png)

```mermaid
flowchart LR
  ZNS["Testnet ZNS registry"] -->|Scheduled listing over Nym| S["Complete, native-validated snapshot"]
  S --> M["Contact Sentinel · local comparison"]
  M -->|Save observed interruption| V["Encrypted per-wallet verification"]
  M --> UI["Address Book and Dashboard"]
  S --> G["Send and Quick Send · main-process review"]
  V --> G
  A["Independent address reference"] -->|Explicit reverification| V
  G -->|Exact outputs and fee| P["Native ZIP-321 proposal"]
```

## Install from a clean checkout

Install Node 22.12+, Yarn Classic, stable Rust and CMake. If Yarn is missing after Node is installed, install it with `npm install --global yarn@1.22.22`. Use the full commit SHA listed in the entry for a submitted build.

```sh
git clone https://github.com/sapogeth/zingo-private-contacts.git
cd zingo-private-contacts
yarn setup
yarn neon
```

## Reproduce the demo

**Live testnet read over Nym**

```sh
node scripts/private-contacts-live.js --nym
```

**Privacy Lab**

```sh
node scripts/private-contacts/privacy-lab.js
```

Open [Privacy Lab](http://127.0.0.1:38862). Use `node scripts/private-contacts/privacy-lab.js --json` for raw metrics. The two SDK requests contain Alice and Bob. The three scheduled shared-snapshot requests contain only pagination fields. The readings are from the local fixture.

![Privacy Lab showing the method and parameters received by the synthetic loopback resolver](docs/contact-sentinel-privacy-lab.png)

**100-contact walkthrough**

In the first terminal, prepare an isolated synthetic testnet wallet and leave the resolver running.

```sh
demo_dir="$(node scripts/private-contacts/demo.js prepare-sentinel)"
printf '%s\n' "$demo_dir"
node scripts/private-contacts/demo.js resolver "$demo_dir"
```

In the second terminal, replace `<demo-dir>` with the printed path.

```sh
ZINGO_PRIVATE_CONTACTS_DEMO_DIR='<demo-dir>' \
  ZINGO_PRIVATE_CONTACTS_FIXTURE=1 ZINGO_PRIVATE_CONTACTS_RECORDING=1 yarn start:prod
```

1. In Address Book, confirm 100 matches. Open a Send review for `max.zec` at `0.0025` TAZ and leave it open.
2. In a third terminal, run `node scripts/private-contacts/demo.js stage '<demo-dir>' changed`. Wait for the next snapshot before continuing. Alice and Max point to new addresses, and Bob's registration has expired.
3. Run `node scripts/private-contacts/demo.js stage '<demo-dir>' restored`. Wait for the next snapshot. The old review is rejected. Address Book shows 97 matches and three contacts that require attention. Max's previously verified address is back, and his interruption remains flagged.
4. Start a new Send review for `max.zec`. Paste the `max` reference from `node scripts/private-contacts/demo.js sentinel-reference` into independent verification. Start another review and confirm once. **Demo payment checked** indicates a dry-run with no broadcast.

The recording refresh runs every eight seconds. The `offline` stage simulates a resolver outage. Start with a fresh profile for every complete walkthrough so previously observed warnings belong to that run.

## Try signed contact updates

![A native-verified signed update waiting for explicit acceptance in the synthetic wallet](docs/contact-signed-update.png)

The [wallet walkthrough and recording kit](docs/hackathon-demo.md) reproduces a rejected signature, an accepted Bonsai update, rejection of a stale review and a new dry-run. The [standalone walkthrough](docs/contact-migration-demo.html) opens as a local HTML file and labels its simulated decisions. [Protocol and threat model](docs/bonsai-contact-updates.md) · [Testnet evidence](docs/testnet-evidence.md) · [Performance results](docs/pq-performance.md)

## Verify and measure

Run the complete Jest regression suite separately from the focused checks.

```sh
yarn test:run
yarn private-contacts:verify
cargo test --locked --release --manifest-path native/Cargo.toml funded_private_contact_proposal_matches_exact_payment_and_never_broadcasts
node scripts/private-contacts/sentinel-benchmark.js
node scripts/private-contacts/benchmark.js
```

Playwright runs against the built renderer in a new Electron profile each time. Close the recording wallet so port 3000 is available.

```sh
yarn script:build
test_tools="$(mktemp -d)"
npm install --prefix "$test_tools" --no-save playwright@1.45.3
export NODE_PATH="$test_tools/node_modules"
node scripts/private-contacts/ui-test.js
node scripts/private-contacts/ui-test.js --quick-send
ZINGO_PRIVATE_CONTACTS_UI_SCREENSHOT=/tmp/contact-sentinel.png node scripts/private-contacts/ui-test.js --sentinel
node scripts/private-contacts/ui-test.js --live-registry
cargo build --locked --release --manifest-path native/Cargo.toml --example contact_key
node scripts/private-contacts/ui-test.js --signed-updates
node scripts/private-contacts/ui-test.js --privacy-downgrade
```

See the [technical report](docs/private-contacts.md) for measured evidence, threat assumptions and limits. The [recording and release kit](docs/private-contacts-demo.md) includes the timed script and submission materials.

## Scope and attribution

Live named payments run on Zcash testnet. The registry and its chain view remain trusted inputs. The client validates response structure and testnet addresses. Multipage listings are checked twice and capped at 10,000 rows, 2 MiB per page and 8 MiB in aggregate. Changes that occur entirely between accepted snapshots are invisible to Sentinel. Address matching does not establish identity or prove control of a destination. An independent trusted channel is required for reverification.

Upstream Zingo Labs and its contributors provide Zingo PC, the address book, Send, Quick Send, Nym integration and Zingolib proposal construction. The Zcash Names project provides the resolver protocol and SDK. This project adds bounded Nym snapshot reads, saved address continuity, native authorization checks, proactive Sentinel, Bonsai file verification and the local labs. See the [license](LICENSE) and [upstream documentation](docs/upstream-zingo-pc.md).

Ilyas ([sapogeth](https://github.com/sapogeth)) owns the project and its submission. Codex assisted with implementation, testing and documentation.

NU8 is active. This experiment authenticates contact changes at the application layer. It uses current wallet capabilities, with future NU9 and NU10 integrations conditional on published protocol and wallet APIs. [Implementation scope and roadmap](docs/bonsai-contact-updates.md#trust-and-upgrade-status)
