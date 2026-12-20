# Telegram and submission copy

## Telegram · short version

**Zingo Private Contacts**

You verified Alice’s address yesterday. Today, her Zcash Name points to a different address. Zingo remembers the address you verified, shows recent changes and pauses payment when the destination changes. A recipient can authenticate an update with an independently pinned Bonsai contact key. A valid signature still cannot override a shielded-only preference.

Lookup stays local, and Mainnet named payments are preview-only. <!-- results -->Recorded on 16404c03 · 439 Mainnet and 31 Testnet records through Nym, one request per snapshot. Synthetic Apple M1 medians over 120 samples were 0.082 ms for native Bonsai verification and 0.172 ms for in-memory staging.<!-- end results --> The demo triages three changes across 100 synthetic contractors. A live named payment delivered 0.0025 TAZ to a dedicated Testnet recipient and reached three confirmations.

Category II · Zingo Challenge. Ilyas (@sapogeth), with OpenAI Codex assistance.

[Repository](https://github.com/sapogeth/zingo-private-contacts) · [Confirmed Testnet transaction](https://testnet.zcashexplorer.app/transactions/26be220ae80f3a4a38caf699c069d5f179d36c92ec8a70e109b8d9d5604949ac)

Append the exact publicly reviewed SHA and the actual video or Pages URL only once each is available. The [checklist](submission-checklist.md) explains how to obtain those links.

## Detailed form description

Zingo Private Contacts is a Zingo PC feature for people and teams who pay the same recipients repeatedly. It combines a shared Zcash Names snapshot delivered over Nym, local name matching, persistent contact continuity, independently authenticated address updates and native proposal checks. Contact Sentinel remembers an observed interruption even when a previous destination returns. The sender explicitly reviews and accepts eligible updates signed with a dedicated experimental Bonsai key. A shielded-only preference still applies to the destination and the native output pool.

A local Rust/WASM verifier checks public signed files without uploading them. An isolated native benchmark and public Mainnet and Testnet reads can be reproduced separately from the browser simulation. A live 0.0025 TAZ payment reached a dedicated Testnet recipient after local name and address verification. The sender and recipient wallet records matched at three confirmations. A separate funded Electron review showed the real fee and Ironwood output in preview-only mode. The offline mock-regtest additionally exercises exact proposal checks. Mainnet named payments are opt-in and preview-only. The business demo explains which three updates need attention among 100 synthetic contractors.

**Team:** Ilyas (@sapogeth), owner and submitter. OpenAI Codex assisted implementation, testing and documentation. **Tracks:** Category II — Identity, Access & Communication, plus Integrating Zcash Names into Zingo. [Technical evidence](evidence-index.md) · [Submission form](https://buildz.cash/submit)
