# Performance

## Clean revision rerun

The clean implementation **3aecf1fd** repeated the same 120-sample workload. Median / p95 / p99 in ms were **0.007020 / 0.009708 / 0.021375** for JSON parsing, **0.016188 / 0.025125 / 0.092959** for fingerprint handling, **0.083187 / 0.097375 / 0.119583** for native verification, and **0.169625 / 0.200083 / 0.238625** for complete in-memory staging. [Raw implementation samples](evidence/benchmark-3aecf1f.json)

On clean `67a50c92`, 120 samples after 10 warmups gave the following results in milliseconds on Apple M1. The benchmark used the same public synthetic address and signed-file fixtures. [Raw clean run](evidence/benchmark-67a50c9.json) · [Source SHA and file checksums](evidence-index.md)

| Stage | Median | p95 | p99 |
| --- | ---: | ---: | ---: |
| Signed JSON parse | 0.006813 | 0.010500 | 0.013541 |
| Fingerprint processing | 0.013313 | 0.021042 | 0.077208 |
| Native Bonsai verification | 0.080000 | 0.084042 | 0.087208 |
| Complete in-memory staging | 0.159292 | 0.188208 | 0.200334 |

The clean implementation also repeated the unique-address snapshot benchmark (30 samples after five warmups). Unchanged refresh median / p95 was **0.177 / 0.493 ms** for 100 contacts, **0.384 / 1.045 ms** for 1,000, and **5.722 / 19.278 ms** for 10,000. The run overlapped with local build and test work. [Raw snapshot processing samples](evidence/diversity-3aecf1f.json)

## Earlier timings and methodology

Earlier application measurements use a release native addon, Bonsai 0.4.0, Zingo 3.1.1, Rust 1.95.0, Node 22.24.0 and Apple M1 / 8 GiB on macOS 14.1.1. The synthetic single-contact scenario uses a 15,988-byte signed file, a real native verifier and in-memory protected-state inputs. Each row uses 120 samples and 10 warmups. Values are milliseconds.

| Stage | Median | p95 | p99 |
| --- | ---: | ---: | ---: |
| JSON parsing of signed file | 0.010583 | 0.012750 | 0.013917 |
| Public key fingerprint handling | 0.024167 | 0.036500 | 0.116458 |
| Native Bonsai signature verification | 0.126959 | 0.128916 | 0.135208 |
| Complete application staging from a file already read into memory | 0.253959 | 0.288708 | 0.313791 |
| Local search, 1 address | 0.000203 | 0.000404 | 0.000425 |
| Local search, 100 unique addresses | 0.000269 | 0.000432 | 0.000629 |
| Local search, 1,000 unique addresses | 0.000283 | 0.000311 | 0.000343 |
| Local search, 10,000 unique addresses | 0.000309 | 0.000383 | 0.000438 |

Local lookup values are per operation within batches of 100 production in-memory lookups. They exclude network traffic, IPC and rendering. Fingerprint timing measures the existing WebCrypto digest and file parsing is measured separately with JSON.parse. Staging includes native parsing, signature verification and application checks. Human approval, file picking and disk I/O are outside this table. [Raw application samples](contact-application-results.json)

The independent distinct-address monitor benchmark uses 30 samples and five warmups per workload. The unchanged 100 / 1,000 / 10,000-address medians were 0.090 / 0.375 / 8.261 ms, with p95s of 0.279 / 0.599 / 27.937 ms. The 10,000-address p95 was 36.386 ms in a separate run under build load. Those are recorded workloads before the current Mainnet pass. An earlier signed-update Electron test measured 118.805 ms to visible signature verification and 112.084 ms from approval to refreshed state, one observation each. [Desktop samples](desktop-contact-results.json) [Distinct addresses and load conditions](contact-diversity-benchmark.md) · [Historical Electron and storage methodology](pq-performance.md#d--electron-timing)

Live retrieval took 12.124 s then 3.549 s for Mainnet (439 records); 15.825 s then 3.369 s for Testnet (27 records). Each chain was measured once with a new Nym client and once with the same client. These are wall times including all observed setup and request work. Nym bootstrap time alone was not instrumented. [Live samples and scope](mainnet-evidence.md)

```sh
yarn --silent private-contacts:benchmark
node scripts/private-contacts/migration-benchmark.js --generate-diverse
ZINGO_CONTACT_PROPOSAL_BENCHMARK=1 cargo test --locked --release --manifest-path native/Cargo.toml --lib funded_private_contact_proposal_matches_exact_payment_and_never_broadcasts -- --nocapture
```

The funded local proposal benchmark measures the native proposal, exact-output and selected-pool checks, fee and clear operation on the same already synchronized mock-regtest wallet. Setup and confirmation are outside the timing. Thirty recorded samples support median and p95. See the test itself for its no-broadcast assertion.

An earlier funded mock-regtest run measured **1.475 ms median / 2.762 ms p95** on Apple M1 with the same release toolchain. [Proposal timing samples](contact-proposal-results.json)
