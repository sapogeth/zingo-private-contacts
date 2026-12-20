# Build Weekend verification · 20 December 2026

The source revision for the desktop package is `adecd1427ee94abfe5f1ec4e86c53f8b80a523a7`. Later documentation and evidence commits can be checked with `git diff --stat adecd142 HEAD`. [Quick paths](judge-guide.md) · [Release](experimental-release.md) · [Screenshots](screenshots/README.md)

| Area | Reproduction and scope |
| --- | --- |
| Native integration | 33 release library tests, including the published Bonsai vector and a funded local proposal, on 16404c03. Use an empty temporary directory for TMPDIR and one test thread to avoid shared lock fixture collisions. The native code is unchanged through adecd142. |
| Public verification | [WASM guide](contact-verifier.md). Use the valid, changed, wrong-key and expired samples, then check a public file. Date eligibility is separate. Use a trusted local build with your own data. |
| Snapshot transport | [Two reads per network](mainnet-evidence.md) on clean 16404c03. Earlier Testnet counts of 27 and 30 are historical. [Raw measurements](performance.md) and [SDK comparison](zns-sdk-comparison.md). |
| Continuity and recovery | [Electron fixture output](evidence/electron-fixtures-final.json). Synthetic signed import, invalid signature, key replacement, independent QR confirmation, policy refusal, fresh review, bounded restoration, Quick Send and protected storage loss. The result records the code each scenario exercised. |
| Funded review | [Two clean repeats](evidence/preview-adecd142.json) after exclusive copy preparation. Wallet progress and confirmed funds are prerequisites. The real [earlier transaction](testnet-payment-evidence.md) used a Node harness. Mainnet named execution remains unavailable. |
| Browser | Chromium via Playwright, file and Pages subpath, keyboard, previous, restart, verifier examples and file bounds. Widths 320, 375, 768, 1120, 1280 and 1440. Desktop emulation does not test physical mobile devices. No Pages deployment was made. |
| Build | Node 22.24, Yarn Classic 1.22.22, Rust 1.95, macOS Apple M1. Setup and native build repeated from a source archive with the existing Cargo cache. 2,139 Jest tests across 177 suites and 23 Node tests passed locally. Production renderer and unchanged LavaMoat policy, TypeScript, main and targeted renderer lint, formatting and native all-target compile checked. The earlier public CI run covers [faa808b5](https://github.com/sapogeth/zingo-private-contacts/actions/runs/50614984892) only. |

After [installation](../README.md#4-installation), use an isolated test machine with a local key service. Playwright 1.45.3 must be resolvable on NODE_PATH for the optional desktop and Chromium tests. The public preview needs a separately prepared funded Testnet profile. Never supply a personal wallet.

```sh
TMPDIR="$(mktemp -d)" cargo test --locked --release --manifest-path native/Cargo.toml --lib -- --test-threads=1
cargo check --locked --all-targets --manifest-path native/Cargo.toml
node --test scripts/private-contacts/*.test.js
CI=true node scripts/test.js --watchAll=false --runInBand --silent
node_modules/.bin/tsc --noEmit
yarn lint:main
node_modules/.bin/eslint src/components/send/components/{PrivateContactModal,SignedContactActions}.tsx
bash scripts/private-contacts/check-format.sh faa808b5
LAVAMOAT_GENERATE_POLICY=1 yarn script:build
git diff --exit-code -- lavamoat/webpack/policy.json
node scripts/private-contacts/public-demo-check.js
node scripts/private-contacts/demo-smoke.js
for mode in signed-updates privacy-downgrade sentinel recovery quick-send; do
  node scripts/private-contacts/ui-test.js "--$mode" || exit 1
done
yarn private-contacts:judge --evidence
yarn private-contacts:judge
node scripts/private-contacts/contact-benchmark.js
node scripts/private-contacts/migration-benchmark.js --generate-diverse
```

[Live Testnet preview](live-testnet-walkthrough.md) · [Trust and recovery](contact-recovery.md) · [Limitations](limitations.md)
