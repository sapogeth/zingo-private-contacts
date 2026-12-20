# Upstream integration for Zingo Labs

- Upstream Zingo PC baseline is `c784cc43b8802e73ebe2c9649fcc1a2a379fc0f6`.
- The published, tested submission baseline for this pass is `6a455067f65ad7e9e639b36bda003a3bdcdaa889`. [Baseline CI](https://github.com/sapogeth/zingo-private-contacts/actions/runs/50607381581)

Upstream already supplies the wallet UI, Send and Quick Send, wallet identity and device-protected settings, Nym integration and native proposal construction. ZNS supplies the resolver and current SDK’s shared cache. Private Contacts adds shared Testnet and opt-in Mainnet list transport over Nym, native address and completeness checks, persistent contact continuity, verified migration, privacy policy and actual native proposal checks. The production SDK pin stays at 0.12.0; the 0.19.0 comparison is isolated. [Measured SDK behavior](zns-sdk-comparison.md)

```mermaid
flowchart LR
  R["ZNS registry for active chain"] -->|Shared scheduled listing over Nym| M["Electron main snapshot"]
  M --> S["Contact Sentinel and protected wallet-local records"]
  F["Signed file"] --> N["Rust Bonsai verifier"]
  K["Independently confirmed key"] --> S
  N -->|Result plus current state checks| S
  S -->|One-use review and shielded preference| P["Native ZIP 321 proposal validation"]
  U["Address Book; Send; Quick Send"] <-->|Bounded IPC| S
```

## Interfaces and storage

`native/src/zns_nym.rs` transports the shared listing with the active Nym session. `public/privateContacts.js` owns snapshot acceptance and one-use review state. `public/contactSentinel.js` and `public/signedContactUpdates.js` own continuity and app-level import logic. `native/src/contact_update.rs` validates the signed format and uses published Bonsai 0.4.0. Zcash address decoding and proposal construction use locked Zingolib and librustzcash libraries. The recipient CLI is a separate example and the browser demo is outside the wallet build.

The preload allowlist exposes named-contact resolve, verify, review/cancel/execute, Sentinel aggregates, individual contact details, forget, key enrollment, shielded preference and signed update stage/accept/cancel. Main binds the active wallet and chain; proposal checks cover exact outputs and an optional required shielded pool. The renderer QR importer fills only the public-key field. It never supplies the independent fingerprint. The wallet stores the address, verification timestamp, observed interruption bit, optional key and fingerprint, monotonic sequence floor, preference, verification method and bounded recent history in protected wallet-scoped local settings. Legacy verified-address strings remain readable. An unavailable vault blocks read or review; missing data does not establish prior trust. [Recovery](contact-recovery.md)

## Review in stages

1. Review registry snapshot transport and strict bounded acceptance, including behavior when Nym is disabled.
2. Review persistent contact continuity and the Address Book/Dashboard status.
3. Review payment review invalidation and native proposal matching. Confirm ordinary explicit-address payments are outside the new UX.
4. Review experimental signed updates, storage, independent fingerprint confirmation, manual fallback and actual selected output pool.
5. Review offline verification, benchmarks and isolated presentation tooling separately from production code.

Check published native vectors, named proposal tests against funded mock-regtest, Node registry/authorization tests, localized renderer tests and Electron recovery, QR and privacy journeys. Real Nym observations are read-only. The separately authorized public Testnet transaction used the wallet guard and native addon through Node. Desktop authorization and broader OS validation remain separate. [Payment evidence](testnet-payment-evidence.md) [Test design and commands](../README.md#6-testing)

## Review the delta

Use `git diff --stat 6ed4b21c` for the Mainnet readiness change, and `git diff --numstat c784cc43` for the full contribution. Review generated measurements and the browser demo separately from production. [Mainnet safeguards and evidence](mainnet-readiness.md)

The final submission pass exposes the native proposal's selected pools in named review and rechecks them before confirmation. The opt-in Testnet rehearsal is development-only, uses a separate wallet directory and stays review-only without the owner's explicit launch option. Keep the rehearsal, Pages workflow and contest assets outside any production upstream PR. Maintenance work concentrates on resolver stability and pagination, network lifecycle, native proposal field evolution and platform-specific protected storage.

[Draft upstream PR](upstream-pr-draft.md)
