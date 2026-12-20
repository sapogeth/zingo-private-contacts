# Draft upstream PR · Preserve Zcash Name contact continuity in Zingo PC

## Problem

An independently checked Zcash Name can later resolve to a different address. The wallet should isolate prior trust per wallet and network and require a new review after a change.

## Proposed first integration

Bring the bounded shared snapshot adapter and network-bound acceptance tests into Zingo PC. Use the existing Nym exit connector and native address decoder. Keep the upstream ordinary-address send and app security policies as they are. Mainnet named payments start opt-in and preview-only.

## Follow-up series

1. Add protected wallet-local continuity and the Address Book status.
2. Bind a named payment review to a fresh snapshot and exact native proposal outputs.
3. Review experimental Bonsai imports, key rotation and explicit acceptance as a separate opt-in module.
4. Keep verification tools, fixtures and presentation outside the wallet build.

The current branch exercises both public registries, funded mock-regtest, and cross-network Electron behavior. Maintainer review should focus on scheduler lifetime, storage versioning, linkability assumptions and localization. A separate post-quantum integration review would cover application framing and trust boundaries. [Architecture](architecture.md) · [Reproduce](judge-guide.md)
