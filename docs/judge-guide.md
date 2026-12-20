# Judge guide

[Start at the homepage](https://sapogeth.github.io/zingo-private-contacts/) · [Verify](https://sapogeth.github.io/zingo-private-contacts/demo/index.html#verify) · [Contractors](https://sapogeth.github.io/zingo-private-contacts/demo/index.html#contractors) · [Evidence](https://sapogeth.github.io/zingo-private-contacts/demo/index.html#evidence)

## 30 seconds

Compare [both addresses](screenshots/blocked-2f8150ba.webp). The saved key signed a change, but the shielded-only rule still pauses payment.

## 2 minutes

Open `demo/index.html` locally. Choose Try interactive demo, step through the change, then try Restored address. Under Verify a signed update compare valid, modified, different-key and expired examples. Finish with the three contractor exceptions. [Verifier boundaries](contact-verifier.md)

## 5 minutes

Run the evidence command below. It compares bytes against the included list. It cannot establish authorship, reproduce a benchmark or validate the chain. Compare [clean preview runs](evidence/preview-adecd142.json) with the [earlier transaction](testnet-payment-evidence.md). Open [performance](performance.md) for source revisions and exclusions.

## Desktop rehearsal

After the native setup below, use an isolated development checkout with placeholder SwapKit credentials. Run these commands in a graphical session.

```sh
tools="$(mktemp -d)"
npm install --prefix "$tools" --ignore-scripts --no-audit --no-fund playwright@1.45.3 axe-core@4.11.3
export NODE_PATH="$tools/node_modules"
yarn script:build
node scripts/private-contacts/demo-smoke.js
yarn private-contacts:demo
```

Expect three PASS records. Observe the saved key check, policy rejection and expired payment review in Send and Quick Send. Each run uses a fresh profile, a loopback registry and simulated execution. The signed examples use native verification. The separate funded mock proposal tests amount, fee and receiver selection. [Recording steps](recording-checklist.md) · [Package status](experimental-release.md)

## Clean Ubuntu 24.04 prerequisites

Use a fresh unprivileged account, Node 22.12+ and Yarn Classic 1.22.22 on PATH, with stable Rust from rustup. On a minimal Ubuntu 24.04 image, install the following system packages through the distribution package manager after reviewing them.

```sh
sudo apt-get update
sudo apt-get install build-essential pkg-config libssl-dev cmake git python3 \
  libgtk-3-0t64 libnss3 libasound2t64 libgbm1 libxss1 libsecret-1-dev xvfb xauth
```

Run the preflight before setup. Setup uses the checked-in Yarn lockfile, the existing lifecycle allowlist and the installer provided by the pinned Electron package. The desktop check verifies the installed runtime before Rust compilation. The published WASM ships in the demo. Install `wasm32-unknown-unknown` only if rebuilding the verifier. On macOS the preflight also checks Command Line Tools and the SDK. Run the desktop rehearsal in an active graphical session, or under Xvfb on Ubuntu.

A manually triggered CI run can set `fresh_dependencies` to disable Yarn and Cargo download caches. The hosted workflow steps show installation, compilation and test results independently. Check the exact run SHA and whether the graphical steps ran.

## Technical review

Run `yarn private-contacts:judge --evidence` for checksum integrity without a native addon.

From the exact submitted revision, use Node 22.12+, Yarn Classic 1.22.22, Rust, CMake and platform build tools. Build the release addon and example CLI before running the judge command.

```sh
node scripts/private-contacts/doctor.js --preflight
yarn setup
yarn private-contacts:doctor
yarn private-contacts:test:node
CI=true yarn test:run
cargo build --locked --release --manifest-path native/Cargo.toml --example contact_key
yarn private-contacts:judge
```

`yarn setup` installs the root lockfile, including `zcashname-sdk`, and prepares the pinned Electron runtime. Installing only the separate trust package does not install the wallet or registry-test dependencies. `yarn test:run` builds the native addon before Jest.

The default checks exercise native Bonsai verification with a published vector and signed files, manual contact verification, per-network state, restored-address warnings, stale and fresh review tokens, shielded-only policy, an exact funded mock-regtest proposal, and the 100-contractor example. The command uses loopback infrastructure and does not access a personal wallet, the public internet or spending authority. Use `yarn --silent private-contacts:judge --json` for machine-readable results. Live checks are printed as **SKIPPED** in this command. **BLOCKED** indicates a missing native artifact or an unavailable live prerequisite in the standalone network command. **FAIL** indicates a rejected test.

```sh
yarn --silent private-contacts:mainnet-check --warm --json
yarn --silent private-contacts:mainnet-check --testnet --warm --json
python3 -m http.server 8000 --bind 127.0.0.1 --directory demo
```

You can open `demo/index.html` directly from a source archive without installing a wallet. Open [the local interactive demo](http://127.0.0.1:8000/) for recorded evidence and synthetic journeys. The Pages workflow publishes the root entry and the `demo/` directory together. Its relative assets and `.nojekyll` marker support subpath hosting. [Wallet recording instructions](hackathon-demo.md)

| Need to verify | Evidence |
| --- | --- |
| Shared ZNS behavior and comparison with SDK | [SDK experiment](zns-sdk-comparison.md) |
| Network capabilities and actual live measurements | [Capability matrix](mainnet-readiness.md) · [Recorded runs](mainnet-evidence.md) |
| Full contact update flow | [Offline recipient and sender](recipient-sender-walkthrough.md) |
| Signing and wallet trust assumptions | [Trust model](trust-model.md) |
| Performance | [Stage measurements and raw data](performance.md) |
| A public Testnet rehearsal | [Isolated walkthrough and funding boundary](live-testnet-walkthrough.md) |
| All claims and checksums | [Evidence index](evidence-index.md) |
