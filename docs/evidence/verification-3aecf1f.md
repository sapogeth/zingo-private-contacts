# Local verification of implementation 3aecf1fd

Implementation commit `3aecf1fd064a62a1a95316807e26caa0edb14592`. macOS 14.1.1 (23B81), Apple M1 ARM64, 8 GiB. Node 22.24.0, Yarn 1.22.22, Rust 1.95.0, Electron 45.6.1, Playwright 1.45.3. Bonsai `zpq-blake2-160` 0.4.0, Nym SDK 4.0.0, Zingolib 9.0.0 pinned at `a71bd053d4d5d177d787066d9abaf2552ec1753d`. The underlying historical evidence files were retained.

| Command or test | Outcome |
| --- | --- |
| `yarn private-contacts:judge` | PASS, four Bonsai/native, 22 Node checks, funded mock-regtest and 100 contractors; live checks explicitly SKIPPED |
| `yarn private-contacts:verify` | PASS, 22 Node and 272 focused Jest tests |
| `yarn test:run --runInBand --silent` and direct Jest rerun | PASS, 2,139 tests in 177 suites |
| `cargo test --locked --offline --release --manifest-path native/Cargo.toml --lib` | PASS, 33 tests including Ironwood and transparent proposal output pools |
| `cargo check --locked --offline --all-targets --manifest-path native/Cargo.toml` | PASS |
| `tsc --noEmit`, `yarn lint:main`, scoped renderer ESLint, formatter | PASS |
| `LAVAMOAT_GENERATE_POLICY=1 yarn script:build` then policy diff check | PASS, production build and no policy diff |
| `node scripts/private-contacts/public-demo-check.js`, `actionlint .github/workflows/private-contacts-pages.yml` | PASS, relative assets, page size and workflow syntax |
| `node scripts/private-contacts/demo-smoke.js` | PASS, seven journeys and contractor queue at 1120, 375 and 320 px, subpath and file launch |
| Playwright wallet: live Mainnet, live Testnet preview, signed, privacy, Sentinel, recovery, Quick Send | PASS in seven isolated runs. Real funding and public Testnet broadcast remained BLOCKED |
| Mainnet and Testnet CLI separately | PASS; two clean network runs per network, both one shared request per result |
| macOS ARM64 packaging from source archive | PASS, both executable and addon ARM64, ZIP integrity and ad-hoc bundle signature verified; no Developer ID, notarization or publication |

An independent source archive reproduced the documented steps with Yarn and Cargo caches. `yarn setup` took **15.65 s**, release Neon **62.06 s**, the example CLI **4.15 s**, and the judge check **86.07 s** including native test relinking. A warm run in the Git checkout reported individual timings in the [judge JSON](judge-3aecf1f.json). These are observed build times on this machine.

During development the first native output-pool assertion expected Orchard. The runtime chose Ironwood at the mock chain height. The updated assertion checks the actual network behavior and separately checks the transparent output. The first screenshot of the rejected update showed only the policy block. The current wallet shows the valid signature and the block together while exposing no acceptance action. [Screenshot](../screenshots/privacy-policy-blocked.webp)
