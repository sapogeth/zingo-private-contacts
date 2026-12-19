# Unique-address benchmark

The earlier [performance report](pq-performance.md) used **two reused destination addresses**. This second run measures **100, 1,000 and 10,000 unique testnet addresses**, with three distinct replacement destinations. The release-mode Rust CLI creates deterministic public transparent testnet encodings with `zcash_address`. No real wallets, seed phrases or funds are involved. Fixture generation was outside the benchmark and took 0.719 seconds wall time, including CLI launch.

The benchmark invokes the production native decoder and signature verifier, snapshot cache, contact monitoring and update logic. A real native decoder is invoked once per unique destination on the first snapshot and only for new destinations on a valid changed snapshot. The isolated decode column uses the same decoder in independent batches of 16, separate from the initial snapshot timing. The registry source is in-process, and the storage column measures JSON serialization and parsing of the protected state payload in memory. OS encryption and file replacement are measured separately in the [earlier Electron report](pq-performance.md).

| Unique destinations | Decode only | Initial load | Unchanged | Three changes | Three signed imports | One accepted | Restoration | State codec |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 0.975 / 4.421 | 1.035 / 4.660 | 0.090 / 0.279 | 0.210 / 0.797 | 0.889 / 0.987 | 0.112 / 0.179 | 0.101 / 0.188 | 0.193 / 0.261 |
| 1,000 | 12.199 / 21.212 | 12.823 / 22.193 | 0.375 / 0.599 | 1.564 / 2.512 | 1.068 / 2.446 | 1.877 / 3.050 | 0.584 / 1.028 | 2.400 / 6.201 |
| 10,000 | 132.978 / 423.379 | 151.912 / 426.850 | 8.261 / 27.937 | 31.368 / 218.927 | 1.404 / 4.926 | 22.957 / 56.923 | 8.914 / 23.889 | 36.687 / 154.165 |

Median / p95 in milliseconds, 30 samples and five warmups per size. Across the 30 recorded samples, initial and incremental snapshot processing called the decoder 3,120, 30,120 and 300,120 times respectively. The standalone decode pass made 3,000, 30,000 and 300,000 additional decoder calls outside those counts. Each workload made 90 real signature verification calls for imports and **0** for monitoring. There were **0 added resolver requests**. No reliable per-stage peak memory was captured. Shared-snapshot network and OS storage times are outside this table.

The 10,000-contact unchanged p95 here is **27.937 ms**. The historical two-address workload measured **6.272 ms** on a separate run. The unique workload’s initial native decoding has a noticeably heavier tail. These are measurements of two different workloads, with no extrapolation to live resolver latency.

A second unique-address run overlapped with a local release build. At 10,000 contacts it measured **16.747 / 36.386 ms** unchanged and **858.566 / 3,590.345 ms** for initial load. Fixture generation took **849.978 ms**, outside stage timings. Sampled Node process RSS ranged from 52.5 to 60.2 MiB at 100, 27.2 to 81.5 MiB at 1,000 and 69.5 to 124.3 MiB at 10,000 contacts. These readings are whole-process samples between operations, with no per-stage high-water mark. [Raw secondary run](contact-diversity-loaded-results.json)

Apple M1 ARM64, 8 GiB RAM, macOS 14.1.1 (Darwin 23.1.0), Rust 1.95.0, Node 22.24.0, release builds, baseline `000cd52c`. The [raw samples](contact-diversity-results.json) carry the measured driver Git blob identifier and date.

## Reproduce

```sh
cargo build --locked --release --manifest-path native/Cargo.toml --example contact_key
work="$(mktemp -d)"
time ./native/target/release/examples/contact_key diversity-fixture "$work/public" > "$work/recipient.json"
public_key="$(node -p 'require(process.argv[1]).publicKey' "$work/recipient.json")"
node scripts/private-contacts/migration-benchmark.js "$work/public" "$public_key" --diverse
```

With the release CLI built, `node scripts/private-contacts/migration-benchmark.js --generate-diverse` also reports fixture generation time and sampled RSS and cleans up its temporary files.

The optional local Performance Lab switches between both recorded workloads. [README](../README.md#5-running-the-project)
