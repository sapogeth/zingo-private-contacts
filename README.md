# Zingo Private Contacts

An experimental extension of upstream [Zingo PC](https://github.com/zingolabs/zingo-pc) that resolves Zcash Names locally and protects a verified recipient when their address changes.

<picture>
  <source media="(max-width: 600px) and (prefers-reduced-motion: reduce)" srcset="docs/visuals/workflow-mobile.png">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/visuals/workflow.png">
  <source media="(max-width: 600px)" srcset="docs/visuals/workflow-mobile.gif">
  <img src="docs/visuals/workflow.gif" alt="An opt-in shared registry snapshot is resolved locally, then a changed address requires a fresh payment review." width="1200">
</picture>

[Browser demo](https://sapogeth.github.io/zingo-private-contacts/demo/index.html#walkthrough) · [Testnet payment](docs/testnet-payment-evidence.md#desktop-send-payment-on-20-december) · [Desktop setup](#4-installation) · [Trust model](docs/trust-model.md)

## Quick start

Open the browser demo without a wallet, or serve the checked-in fixtures:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory demo
```

Start with **Walk through a changed address**. The shared registry snapshot is fetched through Nym. The wallet resolves names against the snapshot locally, checks independent contact trust, and requires a new review when the destination changes. The native wallet owns proposal enforcement.

**Recorded result.** A named Testnet payment sent from Electron reached five confirmations in a separate recipient wallet. Mainnet named payments are preview-only. [Recorded Testnet evidence](docs/testnet-payment-evidence.md#desktop-send-payment-on-20-december) · [Evidence index](docs/evidence-index.md)

## 1. Team

Ilyas ([@sapogeth](https://github.com/sapogeth)) is the project owner and submitter. OpenAI Codex assisted with implementation, testing and documentation. Zcash Build Weekend Kazakhstan · **Category II — Identity, Access & Communication** · **Integrating Zcash Names into Zingo**. [MIT license](LICENSE) · [Native crate attribution](native/Cargo.toml)

## 2. Project Description

- **Contact Sentinel** shows the last verified address, its verification method and the last successful registry refresh. A protected history records up to 12 recent events, including observed returns to the old address.
- **Experimental Bonsai authentication** lets an independently pinned contact key authenticate a proposed destination. The sender explicitly accepts an eligible update and opens a fresh payment review.
- **Shielded only** pauses incompatible changes even with a valid signature. Send and Quick Send share the same native proposal checks.
- **For recurring payments**, the synthetic 100-contractor queue identifies 97 unchanged contacts, one signed update for approval, one independently unverified change and one privacy warning. Its export contains aggregate counts. [Wallet screenshots](docs/screenshots/README.md) · [Contractor results](demo/data/business.json)

## 3. Zcash Integration

| Capability | Testnet | Mainnet |
| --- | --- | --- |
| Shared Nym snapshot and local name lookup | Verified live | Verified live with opt-in |
| Independent contact trust and signed updates | Verified offline | Same network-scoped workflow; native Mainnet fixture verified offline |
| Named review and selected pool checks | Funded mock-regtest and live Testnet evidence | Preview-only; funded Mainnet proposal unverified |
| Public named transaction | Confirmed 0.0025 TAZ to a controlled Zcash Name | Disabled |

<!-- results -->Recorded on 16404c03 · 439 Mainnet and 31 Testnet records through Nym, one request per snapshot. Synthetic Apple M1 medians over 120 samples were 0.082 ms for native Bonsai verification and 0.172 ms for in-memory staging.<!-- end results --> [Recorded samples](demo/data/bench-16404c03.json) · [Measurement scope](docs/performance.md)

ZNS SDK 0.19 already resolves names from a local cache. Zingo Labs provides the wallet UI, native proposal engine and Nym connector. This feature combines fixed shared Nym reads with persistent contact continuity and native ZIP 321 proposal enforcement. Verification uses the published experimental Bonsai implementation `zpq-blake2-160 0.4.0`. The registry receives batch requests and timing metadata. Your lookup terms, contacts and approvals stay local. [SDK experiment](docs/zns-sdk-comparison.md) · [Trust model](docs/trust-model.md) · [Upstream proposal](docs/upstream-proposal.md)

<a id="install-from-a-clean-checkout"></a>
## 4. Installation

Use `node scripts/private-contacts/doctor.js --preflight` before installing dependencies. Run `yarn private-contacts:doctor --json` after setup, or use `--verifier` if rebuilding WASM. [System packages and setup](docs/judge-guide.md#clean-ubuntu-2404-prerequisites)

Use Node 22.12+, Yarn Classic 1.22.22, stable Rust, CMake and platform build tools. From the reviewed revision:

```sh
git clone https://github.com/sapogeth/zingo-private-contacts.git
cd zingo-private-contacts
node scripts/private-contacts/doctor.js --preflight
yarn setup
yarn private-contacts:doctor
yarn neon
cargo build --locked --release --manifest-path native/Cargo.toml --example contact_key
```

<a id="reproduce-the-demo"></a>
## 5. Running the Project

**Reusable trust example.** The [local trust demo](demo/trust.html) uses a shared API for the existing Bonsai contact record and a separately scoped Bonsai device grant. The [installable source package](packages/zcash-trust/README.md) can run outside Zingo. The actual desktop import and the SDK share the same dependency-free contact context checks. Zingo still owns the native signature check, privacy policy, approval and payment proposal. [Dependency review and scope](docs/stvor-zcash-trust.md) · [90-second recording script](docs/stvor-sprint-video.md)


**Desktop rehearsal.** Follow the [isolated setup](docs/judge-guide.md#desktop-rehearsal) to run `yarn private-contacts:demo` for Send and Quick Send. Transactions are simulated. [Packaging limitations](docs/experimental-release.md)

**Browser demo.** Open the local `demo/index.html` in a browser or serve the directory below. The eight scenarios run without a wallet, package install or credentials. Start with **Walk through a changed address** to see the old review blocked, a signed migration accepted and a fresh review prepared. The live and offline results are linked next to the simulations.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory demo
```

Open [the local demo](http://127.0.0.1:8000/). For the wallet use the [isolated demonstration](docs/hackathon-demo.md#wallet-recording-setup), [live Testnet rehearsal](docs/live-testnet-walkthrough.md) or [Mainnet opt-in](docs/mainnet-readiness.md#enable-locally).

<a id="verify-and-measure"></a>
## 6. Testing

Run `yarn setup` first for any root Yarn test or desktop build. For the independent SDK and website build, a fresh clone only needs Node 22.13+ and npm.

```sh
npm ci --ignore-scripts --prefix packages/zcash-trust
npm test --prefix packages/zcash-trust
npm run build:demo --prefix packages/zcash-trust
```

The checked-in browser demo opens directly without any toolchain. For wallet regressions:

```sh
yarn private-contacts:judge
yarn --silent private-contacts:mainnet-check --warm --json
yarn --silent private-contacts:mainnet-check --testnet --warm --json
yarn --silent private-contacts:benchmark
```

The first command runs functional tests without public network access after setup. `yarn private-contacts:judge --evidence` verifies the recorded file checksums without a wallet or native addon. Checksums alone cannot reproduce a test or establish who created the files. [Judge guide](docs/judge-guide.md) · [Evidence and checksums](docs/evidence-index.md)

## 7. Project Limitations

Mainnet named execution stays disabled. Public Testnet funding, authorization and confirmation are separate evidence stages. The registry reports its own chain view, and changes entirely between snapshots may go unnoticed. Recovery requires the local protected state or independent verification again. The wallet simulation is synthetic. Its separate Rust/WASM tool checks real signatures offline without enrolling contacts or authorizing payments. [Payment evidence](docs/testnet-payment-evidence.md) · [Full limitations](docs/limitations.md) · [Recovery](docs/contact-recovery.md)
