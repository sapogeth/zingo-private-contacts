# Upstream integration for Zingo Labs

- Upstream Zingo PC baseline is `c784cc43b8802e73ebe2c9649fcc1a2a379fc0f6`.
- The last published, tested submission baseline is `000cd52c4fb4830de525c9a1ba1ebdd9e9ba8a11`. This guide also covers the final readiness pass built on top of it. [Baseline CI](https://github.com/sapogeth/zingo-private-contacts/actions/runs/50544906499)

Upstream already supplies the wallet UI, Send and Quick Send, wallet identity and device-protected settings, Nym integration and native proposal construction. ZNS supplies the resolver and current SDK’s shared cache. Private Contacts adds shared testnet list transport over Nym, native address and completeness checks, persistent contact continuity, verified migration, privacy policy and actual native proposal checks. The production SDK pin stays at 0.12.0; the 0.19.0 comparison is isolated. [Measured SDK behavior](zns-sdk-comparison.md)

```mermaid
flowchart LR
  R["ZNS testnet registry"] -->|Shared scheduled listing over Nym| M["Electron main snapshot"]
  M --> S["Contact Sentinel and protected wallet-local records"]
  F["Signed file"] --> N["Rust Bonsai verifier"]
  K["Independently confirmed key"] --> S
  N -->|Result plus current state checks| S
  S -->|One-use review and shielded preference| P["Native ZIP 321 proposal validation"]
  U["Address Book; Send; Quick Send"] <-->|Bounded IPC| S
```

## Interfaces and storage

`native/src/zns_nym.rs` transports the shared listing with the active Nym session. `public/privateContacts.js` owns snapshot acceptance and one-use review state. `public/contactSentinel.js` and `public/signedContactUpdates.js` own continuity and app-level import logic. `native/src/contact_update.rs` validates the signed format and uses published Bonsai 0.4.0. Zcash address decoding and proposal construction use locked Zingolib and librustzcash libraries. The recipient CLI is a separate example and the browser demo is outside the wallet build.

The preload allowlist exposes named-contact resolve, verify, review/cancel/execute, Sentinel aggregates, individual contact details, forget, key enrollment, shielded preference and signed update stage/accept/cancel. Main binds the active wallet and chain; proposal checks cover exact outputs and an optional required shielded pool. The renderer QR importer fills only the public-key field. It never supplies the independent fingerprint. The wallet stores the address, observed interruption bit, optional key and fingerprint, monotonic sequence floor and preference in protected wallet-scoped local settings. Legacy verified-address strings remain readable. An unavailable vault blocks read or review; missing data does not establish prior trust. [Recovery](contact-recovery.md)

## Review in stages

1. Review registry snapshot transport and strict bounded acceptance, including behavior when Nym is disabled.
2. Review persistent contact continuity and the Address Book/Dashboard status.
3. Review payment review invalidation and native proposal matching. Confirm ordinary explicit-address payments are outside the new UX.
4. Review experimental signed updates, storage, independent fingerprint confirmation, manual fallback and actual selected output pool.
5. Review offline verification, benchmarks and isolated presentation tooling separately from production code.

Check published native vectors, named proposal tests against funded mock-regtest, Node registry/authorization tests, localized renderer tests and Electron recovery, QR and privacy journeys. Real Nym observations are read-only; controlled funded public testnet authorization and broad OS validation remain outside this pass. [Test design and commands](../README.md#6-testing)

## Change statistics

Measured against upstream at the local readiness tree. Assets, raw benchmark data and demonstration code are outside production totals.

| Category | Files | Added | Removed | Binary assets |
| --- | ---: | ---: | ---: | ---: |
| Production Rust | 3 | 449 | 0 | 0 |
| Production renderer and Electron, including locales | 34 | 2,860 | 403 | 0 |
| Tests | 15 | 2,141 | 219 | 0 |
| Documentation | 13 | 1,335 | 643 | 0 |
| Fixtures, labs, CLI and generated benchmark evidence | 48 | 16,191 | 0 | 8 |
| Vendored Bonsai vector files and attribution | 5 | 203 | 0 | 2 |
| Build, CI and other configuration | 4 | 88 | 2 | 0 |

For exact paths and counts, run `git diff --numstat c784cc43 HEAD`.
