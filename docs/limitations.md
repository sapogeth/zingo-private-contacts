# Limitations

- The live service provides a reported snapshot. Bounded pagination and repeated multipage reads detect observed inconsistencies. They cannot prove the operator's completeness, its chain tip or the absence of changes between samples. The documented deployment path is marked read-only by its publisher.
- Nym plus shared requests limits resolver exposure to batch traffic and metadata. Zingo's contact state remains local. A transparent output can still reveal the destination and amount on-chain.
- Mainnet Private Contacts is opt-in with proposal preview. Mainnet named execution is disabled. There is no funded Mainnet proposal or public Testnet transaction evidence in this pass.
- The wallet review's general privacy badge estimates privacy from balances and the destination. The native proposal checks the selected output pool when a shielded-only rule applies. Exact pool evidence in this repository comes from the funded mock-regtest assertions.
- A wallet seed restore cannot restore contact continuity or the accepted sequence. A contact key authenticates changes under one pin, with renewal independently confirmed. Organizations still use their own payment approvals.
- Bonsai 0.4.0 is experimental contact authentication. Zcash transactions and consensus retain their upstream cryptographic protections. This integration carries no independent security audit or maintainer approval.
- The demo replays synthetic interactions in a browser. Cryptographic evidence comes from Rust and Electron. The test matrix covers a macOS desktop and Chromium layouts; human translation review and broader OS testing remain open.
