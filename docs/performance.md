# Performance

## Build Weekend sample · 16404c03

Clean Apple M1, 8 GiB, macOS Darwin 23.1, release addon, Rust 1.95, Node 22.24. Synthetic public 15,988-byte Testnet update, 10 warmups, 120 measured samples. Milliseconds. [Raw timings](../demo/data/bench-16404c03.json). Staging includes checks and signature verification. It excludes file reads, persistence, network and UI. No speedup is inferred across machines or loads.

| Stage | Median | p95 | p99 |
| --- | ---: | ---: | ---: |
| jsonParse | 0.007291 | 0.009583 | 0.012375 |
| keyFingerprint | 0.015604 | 0.038666 | 0.137083 |
| nativeSignature | 0.081646 | 0.084250 | 0.085292 |
| stagedUpdate | 0.172229 | 0.203250 | 0.246625 |
| historyObservation | 0.001917 | 0.002917 | 0.005500 |

[Distinct addresses](../demo/data/snap-16404c03.json), 5 warmups, 30 measurements each. Changed and unchanged are separate local snapshot workloads. Decoding is measured independently. No p99 for 30 samples.

| Contacts and operation | Median ms | p95 ms |
| --- | ---: | ---: |
| 100 · decoding | 0.6975 | 0.8905 |
| 100 · initial | 0.7458 | 0.8465 |
| 100 · unchanged | 0.0463 | 0.0627 |
| 100 · changed | 0.1412 | 0.3008 |
| 1000 · decoding | 6.8827 | 7.3546 |
| 1000 · initial | 6.7909 | 7.2132 |
| 1000 · unchanged | 0.1910 | 0.2289 |
| 1000 · changed | 1.0890 | 1.2135 |
| 10000 · decoding | 68.9351 | 88.4343 |
| 10000 · initial | 69.7862 | 83.5261 |
| 10000 · unchanged | 3.4843 | 4.2796 |
| 10000 · changed | 14.4784 | 19.3507 |

[Electron observations](evidence/electron-fixtures-final.json) use separate workloads. For 100 synthetic contacts with one repeated address, safeStorage encryption, serialization, writing and renaming a temporary file took 0.2007 ms median and 0.3704 ms p95 (30 writes, zero dedicated warmups, no fsync, 16404c03). The signed fixture at 2f8150ba took 76.74 ms from import click to visible verification and 80.05 ms from acceptance to state. These are individual UI observations including Playwright, not distributions. [Separate network timings](mainnet-evidence.md). Check displayed values with `node scripts/private-contacts/metrics.js`. Use `--write` to regenerate from the pinned samples.

## Historical contact history release rerun

The application benchmark ran on clean `05e3d574` with an Apple M1, macOS 14.1.1, Node 22.24.0, Rust 1.95.0 and a release native addon. It used 120 recorded samples after 10 warmups per microbenchmark and a public synthetic signed file. Timings are in milliseconds and exclude network work. The machine also ran local verification during sampling. The high-tail values describe this run.

| Stage | Min | Median | p95 | p99 | Max |
| --- | ---: | ---: | ---: | ---: | ---: |
| Signed JSON parsing | 0.010250 | 0.012292 | 0.026833 | 0.236542 | 5.236000 |
| Fingerprint processing | 0.020750 | 0.031229 | 0.635500 | 2.911916 | 10.310417 |
| Native Bonsai signature verification | 0.126167 | 0.127979 | 0.590334 | 1.031542 | 1.666917 |
| Complete in-memory migration staging | 0.247250 | 0.279229 | 1.597875 | 4.089000 | 21.113708 |
| One bounded history update | 0.002583 | 0.003625 | 0.039041 | 0.355916 | 0.672875 |
| Local lookup, 1 entry | 0.000188 | 0.000213 | 0.000759 | 0.003197 | 0.004217 |
| Local lookup, 100 entries | 0.000255 | 0.000420 | 0.001322 | 0.002314 | 0.004035 |
| Local lookup, 1000 entries | 0.000223 | 0.000373 | 0.001045 | 0.001540 | 0.004048 |
| Local lookup, 10000 entries | 0.000430 | 0.000757 | 0.002323 | 0.003575 | 0.017971 |

The history sample records one changed registry observation into a bounded in-memory history. It excludes safeStorage encryption, disk writes and renderer work. Local lookups are per-operation values from batches of 100 lookups.

The distinct-address snapshot and funded mock-regtest proposal each used 30 timed samples after five warmups. The panel omits p99 for these sample sizes.

| Workload | Min | Median | p95 | Max |
| --- | ---: | ---: | ---: | ---: |
| Initial snapshot, 100 contacts | 0.786 | 0.995 | 1.415 | 1.714 |
| Initial snapshot, 1000 contacts | 9.629 | 14.957 | 181.001 | 182.509 |
| Initial snapshot, 10000 contacts | 88.880 | 106.161 | 218.090 | 347.027 |
| Funded native proposal validation | 1.469 | 1.488 | 1.838 | 2.212 |

[Application raw samples](evidence/continuity-benchmark-05e3d574.json) · [Snapshot raw samples](evidence/continuity-snapshots-05e3d574.json) · [Native proposal samples](evidence/continuity-proposal-05e3d574.json)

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
