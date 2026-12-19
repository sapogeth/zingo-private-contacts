# Post-quantum contact performance

Measured on December 20, 2026 in Almaty (December 19 UTC), Apple M1 ARM64 with 8 GiB RAM, macOS 14.1.1, Rust 1.95.0, Node 22.24.0 and Electron 45.6.1. The native addon and CLI were release builds using the pinned Bonsai 0.4.0 dependency. The baseline is `d631bba66c621a5802b2defbf968a40207919150`. Raw samples and the measured source tree are in [the sanitized report](pq-performance-results.json).

## A · Real Bonsai operations

Each timed warm operation has 30 observations after five warmups and an initial cold sample. Key generation uses a fresh operating-system-random seed per observation. Key generation excludes the OS random reader and file writes. The verification pipeline adds JSON parsing, address decoding and the pinned-key check.

| Local operation | Cold ms | Warm median / p95 ms |
| --- | ---: | ---: |
| Prepare signing key | 41.224 | 41.282 / 45.538 |
| Build and sign update | 35.486 | 34.370 / 38.099 |
| Signature verification | 0.136 | 0.129 / 0.145 |
| Verification pipeline | 0.286 | 0.264 / 0.289 |

The public key is 40 bytes, the signature is 7,812 bytes, and the compact signed-record sample is 15,988 bytes.

## B · Monitoring and application work

The controlled scheduler publishes four in-process snapshots per repetition. Contact counts equal registry sizes in this workload. The native decoder verifies the two distinct destination addresses as needed. Three contacts change; three files are verified sequentially, one import is pending at a time, then one accepted update is persisted and a different contact returns to its original address. Acceptance runs the wallet's application state machine with simulated user consent and an in-memory persistence codec. See the Electron isolated file measurements below for actual safeStorage encryption and write samples.

| Contacts | Initial | Unchanged | Three changed | Three imports | One accepted | Observed restoration | Persistence codec |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 0.042 / 0.278 | 0.013 / 0.016 | 0.053 / 0.159 | 0.826 / 0.996 | 0.019 / 0.027 | 0.013 / 0.021 | 0.023 / 0.025 |
| 100 | 0.071 / 0.407 | 0.056 / 0.072 | 0.158 / 0.361 | 0.867 / 2.242 | 0.101 / 0.117 | 0.043 / 0.067 | 0.185 / 0.202 |
| 1,000 | 0.156 / 0.881 | 0.173 / 0.202 | 1.153 / 1.369 | 0.861 / 0.928 | 1.549 / 1.726 | 0.300 / 0.682 | 1.959 / 2.233 |
| 10,000 | 5.943 / 11.614 | 4.045 / 6.272 | 19.038 / 23.599 | 1.739 / 3.536 | 15.667 / 19.179 | 3.822 / 5.916 | 24.323 / 27.699 |

Median / p95 milliseconds, 30 recorded observations and five warmups per size. Staging executed 90 native verification calls per size across the recorded samples. Monitoring and restoration executed **zero**. No phase sent a network request. Counting the scheduled in-process loads shows zero added by contact work. The codec column sums JSON round trips for three changed warnings and one trusted acceptance in the same iteration. These timings exclude network reads and actual OS storage.

For a direct historical comparison with the same `sentinel-benchmark.js` command, the 10,000-row in-process **unchanged page collection** was 13.763 / 21.906 ms at baseline and 13.631 / 21.898 ms after integration. The **1,000-contact unchanged comparison** was 0.303 / 0.532 ms at baseline and 0.302 / 0.643 ms after integration. Each has 30 samples. These independent runs show some tail variation. They cannot identify a causal speedup or replace a live transport benchmark.

## C · Reverification workload

Given two previously accepted records and one newly presented record, reverifying the three-file collection took **0.818 / 1.700 ms** and made 90 verification calls across 30 samples. Verifying the single new record took **0.259 / 0.404 ms** and made 30 calls. Both ran the same native verifier. The incremental path assumes the other two accepted records remain trusted and checks the current registry, key, sequence, time and policy before a new record can change state. This measures workload reduction.

## Reproduce

```sh
yarn neon
cargo build --locked --release --manifest-path native/Cargo.toml --example contact_key
cli=./native/target/release/examples/contact_key
fixture_root="$(mktemp -d)"
"$cli" fixture "$fixture_root/signed" > "$fixture_root/key.json"
fixture_key="$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1])).publicKey' "$fixture_root/key.json")"
yarn --silent private-contacts:pq-benchmark
yarn --silent private-contacts:migration-benchmark "$fixture_root/signed" "$fixture_key"
node scripts/private-contacts/sentinel-benchmark.js
```

The optional Playwright `--signed-updates` journey records end-to-end import and acceptance timing. The `--startup-probe` journey times opening an isolated testnet demo profile and navigating to Sentinel. The `--sentinel` journey separately measures `safeStorage` and atomic file replacement with synthetic data. [Wallet and test commands](../README.md#verify-and-measure)

## D · Electron timing

The synthetic signed-update journey took **281.37 ms** from import click to visible verification and **48.88 ms** from acceptance click to a refreshed trusted binding. These are single observations with Playwright, the scripted dialog choice, IPC and React. They do not measure the user's time to select a file or approve the address. A separate Electron journey verified a genuine Bonsai file authorizing an Orchard-to-transparent transition. The shielded-only policy blocked it, then removing the preference explicitly exposed the downgrade warning and allowed the user to review the change. [Signed update](contact-signed-update.png) · [Privacy warning](contact-privacy-downgrade.png)

Using 30 synthetic file measurements per size, serialization, `safeStorage` encryption and temporary-file replacement took **0.210 / 0.296 ms** at 10 records, **0.264 / 0.351 ms** at 100, **0.631 / 0.985 ms** at 1,000 and **5.976 / 7.234 ms** at 10,000, median / p95. Those measurements use the production encryption API and an isolated synthetic file, without production settings data.

The startup probe alternated existing and updated builds over six isolated launches each. The first sample per build was separate (2,945 / 3,485 ms to the renderer bridge). Each remaining process started a fresh Electron instance with OS caches already exercised. The warm-run figures below are median / nearest-rank p95 over five samples per build. Timing starts after fixture profile creation.

| UI milestone | Baseline ms | Updated ms |
| --- | ---: | ---: |
| Launch to ready renderer bridge | 2,995 / 3,120 | 3,193 / 3,328 |
| Launch to visible 100-contact dashboard summary | 3,687 / 4,938 | 3,927 / 4,490 |
| Open Address Book to visible Sentinel summary | 113 / 417 | 108 / 204 |

The warm renderer median increased **6.6%** in this small series, above the 5% target. The probe includes process launch, bundle load and automation overhead. Its sample count and instrumentation cannot isolate a cause or establish a high-percentile guarantee. The native signature call runs on the blocking worker pool; frame-rate profiling during verification and the optional Ed25519 comparison were outside these measurements. [Performance Lab capture](contact-performance-lab.png)
