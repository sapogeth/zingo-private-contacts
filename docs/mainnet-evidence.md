# Live Mainnet and Testnet evidence

## Recorded reads on 16404c03

[Mainnet](../demo/data/main-16404c03.json) and [Testnet](../demo/data/test-16404c03.json) each completed two reads. Cold and reused connection retrieval times were 9.039 and 6.373 seconds for Mainnet, 5.524 and 2.339 for Testnet. Each snapshot used one request through Nym. Counts can change. See [current results](../README.md#3-zcash-integration).

## Historical clean revisions

On clean **3aecf1fd064a62a1a95316807e26caa0edb14592**, the final implementation again validated 439 Mainnet records and 27 Testnet records. Mainnet took **15.965 / 10.210 s** and Testnet **9.642 / 5.268 s** for the new and reused Nym clients. Each complete response took one shared request. The live Electron checks separately exercised network retirement, disabled lookup on Nym-off and the isolated Testnet preview route. [Mainnet JSON](evidence/mainnet-3aecf1f.json) · [Testnet JSON](evidence/testnet-3aecf1f.json) · [Electron observations](evidence/electron-3aecf1f.json)

On clean **67a50c92d5b7ab2cc9b992090ad8e97a9c5e5029**, Mainnet validated 439 of 439 records (140,545 bytes) in **21.128 s** with a new Nym client and **9.595 s** with the same client. Testnet validated 27 of 27 records (8,173 bytes) in **6.584 s** and **3.605 s**. Each retrieval took one shared request. Both had no direct fallback or broadcast. Each snapshot check also ran 1,000 local lookups. These are individual network observations. [Mainnet clean JSON](evidence/mainnet-67a50c9.json) · [Testnet clean JSON](evidence/testnet-67a50c9.json)

## Earlier working-tree observations

Zingo 3.1.1, Apple M1 ARM64, macOS 14.1.1, Node 22.24.0, Rust 1.95.0 release Neon addon. Measured on December 20, 2026 Almaty time. The raw run records the base Git revision and marks the working tree as modified. Requests contain no names or addresses.

| Network | Nym client | Shared requests | Valid addresses | Payload | Retrieval | Native decode |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Mainnet | New | 1 | 439/439 | 140,545 B | 12.124 s | 33.587 ms |
| Mainnet | Same client | 1 | 439/439 | 140,545 B | 3.549 s | 37.528 ms |
| Testnet | New | 1 | 27/27 | 8,173 B | 15.825 s | 2.405 ms |
| Testnet | Same client | 1 | 27/27 | 8,173 B | 3.369 s | 11.576 ms |

Each response contained a single complete page by the reported total. There was no direct fallback, wallet, spending authority or broadcast. Each run tested 1,000 local map lookups after five warmups. Mainnet p95 was 0.416 µs in the new-client run and 0.334 µs in the repeat; these submicrosecond readings include JS timer overhead and have no renderer or IPC component. The two network observations per chain show cold versus reused-client behavior for these runs; they are too few to estimate a latency percentile. [Mainnet JSON](mainnet-results.json) · [Testnet JSON](live-testnet-results.json)

A separate direct protocol diagnostic found that the documented Mainnet endpoint and the SDK aliases `light.zcash.me/zns-mainnet` and `main.zcashnames.com` answered the typed page and positional empty-query read. The documented endpoint returned all 439 entries in its complete typed response, with all 439 passing the native Mainnet decoder. Those diagnostic requests exercised API compatibility only; the table records independent Nym reads.

The Electron `--live-mainnet` check opened a disposable Mainnet profile, waited for the real Nym snapshot, confirmed no monitored contacts at initialization, refused named execution, then opened a Testnet wallet and checked that the former Mainnet snapshot was inaccessible. It verified that turning off Nym left name lookup disabled. The first Electron attempts surfaced a test-harness wallet-switch problem and an incorrect callback argument in the wallet address decoder; the passing rerun followed both fixes. [Desktop evidence](desktop-contact-results.json)

Native tests use generated public Mainnet addresses and a dedicated contact signing fixture. Funded proposal review and exact recipient, memo, amount, fee and output pool were exercised in mock-regtest. A funded Mainnet proposal and a Mainnet transaction were outside the live checks.

```sh
yarn neon
yarn --silent private-contacts:mainnet-check --warm --json
yarn --silent private-contacts:mainnet-check --testnet --warm --json
# With the renderer built and Playwright available via NODE_PATH:
node scripts/private-contacts/ui-test.js --live-mainnet
node scripts/private-contacts/ui-test.js --live-registry
```

[Compatibility, opt-in and limits](mainnet-readiness.md)
