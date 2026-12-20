# Upstream proposal for Zingo Labs

A Zcash Name can resolve to a different address between paying the same person twice. The wallet should show what it previously verified and require a fresh decision before paying the new destination.

## Proposed change

Add shared Nym registry snapshots, local name resolution and protected continuity records. Address Book shows recent observations, the previous verification method and the last successful refresh. Send and Quick Send share the same review invalidation and native ZIP 321 checks. A user can independently verify a destination or review a migration authenticated by a dedicated, previously pinned experimental Bonsai key.

Upstream `c784cc43b8802e73ebe2c9649fcc1a2a379fc0f6` supplies Electron, wallet-scoped storage, Zcash proposal construction, address decoding and the underlying Nym integration. ZNS supplies name registration and resolution; the current ZNS SDK already caches a shared registry. This contribution adds account-scoped continuity, the transport and refresh policy for this snapshot, independent approvals and payout safeguards. [Upstream baseline](https://github.com/zingolabs/zingo-pc/commit/c784cc43b8802e73ebe2c9649fcc1a2a379fc0f6) · [SDK comparison](zns-sdk-comparison.md)

## Architecture and compatibility

- The main process owns complete snapshots and payment review tokens. Turning off Nym clears the current private snapshot and review. Shared requests carry pagination and timing metadata. Names entered in the wallet and contact history stay local.
- Protected wallet/network buckets retain their previous representation. New records add a verification method and at most 12 recent events. Existing string and object records remain readable. On an older build, history can be ignored or lost as it rewrites a record; current trust remains subject to that build’s rules. Contact deletion removes associated history.
- Mainnet resolution and proposal preview require opt-in. Named Mainnet execution is disabled. Explicit-address payment continues through the upstream wallet path.
- Existing locks supply Bonsai `zpq-blake2-160` 0.4.0 for contact authentication, Zingolib for proposal and decoding, Nym for transport and the existing ZNS SDK. The optional Playwright runner is test-only. QR carries the public key; signed updates travel by file.
- At most 12 recent events are kept. Registry changes between accepted snapshots may go unseen. The registry still provides its own view and initial address/key trust requires confirmation through an independent channel.

## Proposed pull requests

| Scope | Acceptance test | Rollback boundary |
| --- | --- | --- |
| Wallet-scoped continuity | Restore A after B and restart | Preserve history and require independent review |
| Shared Nym snapshots | Disable Nym during refresh | Stop refresh and invalidate reviews |
| Native proposal guard | Change a fee or pool after review | Block named execution |
| Experimental signed updates | Reject expired and wrong-key files | Disable import, preserve pins and sequence floors |
| Optional contractor queue | Reproduce 97 + 3 without extra queries | Hide queue, retain per-payment checks |
| Competition assets | Offline browser smoke test | Keep demo outside wallet builds |

## Integration path

1. Isolate shared Nym reads, cancellation, snapshot bounds and lifecycle.
2. Introduce contact history, privacy rules and proposal review together. Keep independent manual checks available.
3. Offer experimental signed migrations separately. Users can leave the key unenrolled. There is no global kill switch in this build. An upstream split should gate both IPC and UI, preserving existing policy, interruption state and sequence floors when disabled.
4. For 2027 planning, reuse the capability decoder and review invalidation interface when upstream officially supports new receivers. Reject unknown types pending support. Preserve shielded preferences across formats and insist on a new proposal. No network date is assumed.

Monitoring uses shared refreshes plus local comparisons. [Measurements](performance.md) distinguish cold decoding and changed or unchanged refreshes. Large registries increase bandwidth and memory. The browser-only verifier is isolated from the desktop build.

## Review order

1. Review typed registry reads, bounds, network lifecycle and Nym-off behavior.
2. Review protected continuity, bounded history, deletion and rollback to independent verification.
3. Review Send and Quick Send integration, candidate invalidation and native proposal checks.
4. Review the experimental signing/import workflow and shielded policy as a separately reviewable change.
5. Keep the submission site, release assets and owner-only Testnet walkthrough outside production changes.

## Verification

Run `yarn private-contacts:judge` after the native addon and example CLI build. Run the isolated Electron scenario for the observed A → B → A history and live Testnet preview. [Judge guide](judge-guide.md) · [Desktop walkthrough](live-testnet-walkthrough.md) · [Evidence index](evidence-index.md)

## Draft PR description

**Title** — Add wallet-local continuity checks for Zcash Names

When a saved name resolves to a different address, show the last verified destination and pause the old payment review. Read the shared registry through the wallet’s Nym session, resolve locally, and use the native proposal to bind the new review to the chosen amount, recipient and output pool. Include isolated fixtures for registry failure, address restoration, wallet switching, migration rejection and a fresh review.

Reviewers can start with the snapshot and continuity changes. Experimental contact authentication and the contest tooling can follow in separate PRs.
