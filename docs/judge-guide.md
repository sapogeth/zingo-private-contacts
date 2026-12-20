# Judge guide

## 30 seconds

Compare [both addresses](screenshots/blocked-2f8150ba.webp). The saved key signed a change, but the shielded-only rule still pauses payment.

## 2 minutes

Open `demo/index.html` locally. Choose Try interactive demo, step through the change, then try Restored address. Under Verify a signed update compare valid, modified, different-key and expired examples. Finish with the three contractor exceptions. [Verifier boundaries](contact-verifier.md)

## 5 minutes

Run the evidence command below. It compares bytes against the included list. It cannot establish authorship, reproduce a benchmark or validate the chain. Compare [clean preview runs](evidence/preview-adecd142.json) with the [earlier transaction](testnet-payment-evidence.md). Open [performance](performance.md) for source revisions and exclusions.

## Technical review

Run `yarn private-contacts:judge --evidence` for checksum integrity without a native addon.

From the exact submitted revision, use Node 22.12+, Yarn Classic 1.22.22, Rust, CMake and platform build tools. Build the release addon and example CLI before running the judge command.

```sh
yarn setup
yarn neon
cargo build --locked --release --manifest-path native/Cargo.toml --example contact_key
yarn private-contacts:judge
```

The default checks exercise native Bonsai verification with a published vector and signed files, manual contact verification, per-network state, restored-address warnings, stale and fresh review tokens, shielded-only policy, an exact funded mock-regtest proposal, and the 100-contractor example. The command uses loopback infrastructure and does not access a personal wallet, the public internet or spending authority. Use `yarn --silent private-contacts:judge --json` for machine-readable results. Live checks are printed as **SKIPPED** in this command. **BLOCKED** indicates a missing native artifact or an unavailable live prerequisite in the standalone network command. **FAIL** indicates a rejected test.

```sh
yarn --silent private-contacts:mainnet-check --warm --json
yarn --silent private-contacts:mainnet-check --testnet --warm --json
python3 -m http.server 8000 --bind 127.0.0.1 --directory demo
```

You can open `demo/index.html` directly from a source archive without installing a wallet. Open [the local interactive demo](http://127.0.0.1:8000/) for recorded evidence and synthetic journeys. For GitHub Pages, publish only the `demo/` directory as the static artifact. Its relative assets and `.nojekyll` marker are ready for root or subpath hosting. [Wallet recording instructions](hackathon-demo.md)

| Need to verify | Evidence |
| --- | --- |
| Shared ZNS behavior and comparison with SDK | [SDK experiment](zns-sdk-comparison.md) |
| Network capabilities and actual live measurements | [Capability matrix](mainnet-readiness.md) · [Recorded runs](mainnet-evidence.md) |
| Full contact update flow | [Offline recipient and sender](recipient-sender-walkthrough.md) |
| Signing and wallet trust assumptions | [Trust model](trust-model.md) |
| Performance | [Stage measurements and raw data](performance.md) |
| A public Testnet rehearsal | [Isolated walkthrough and funding boundary](live-testnet-walkthrough.md) |
| All claims and checksums | [Evidence index](evidence-index.md) |
