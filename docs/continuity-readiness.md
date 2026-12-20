# Contact continuity readiness

| Requirement | Status | Evidence or remaining action |
| --- | --- | --- |
| Independent address verification, stale review, A → B → A and signed acceptance | Verified offline | Protected history regression, Send/Quick Send guards and Electron fixtures. [Trust model](trust-model.md) |
| Verification date, method, previously verified and current addresses, network and refresh | Implemented | Wallet detail shows source and a bounded timeline. Legacy records retain their saved address and receive history on later observations or user actions. |
| Portable contact information | Partially implemented | File-based signed update and dedicated public-key file/QR are available. Send the initial address separately. A combined Contact Passport is deferred. [Enrollment and recovery](contact-recovery.md) |
| Bonsai context, key replacement, replay and policy | Verified offline | Existing native published vector and migration tests. Key fingerprints require independent confirmation. |
| Real named Testnet payment | Verified live | Historical payment used the named-payment guard through Node and was observed in both isolated wallets. [Payment evidence](testnet-payment-evidence.md) |
| Funded Electron review | Verified live | Scoped to real Testnet name, a funded isolated copy, matching proposal details and a disabled send action. [Walkthrough](live-testnet-walkthrough.md) |
| Desktop broadcast and recipient confirmation for that desktop send | Requires owner | Enable the final Testnet step only in the owner’s original dedicated profile. |
| Privacy Observatory | Verified offline | Synthetic resolver trace counts requests during local searches. Live Nym snapshot samples are separate. Wallet synchronization and linkability analysis are outside the trace. |
| Mainnet resolution and preview policy | Verified live and offline | Live listing and native address decoding; funded Mainnet proposal remains unverified. Named broadcast is disabled. [Matrix](mainnet-readiness.md) |
| Pages and submission | Requires owner | Enable Actions as Pages source and dispatch the existing workflow from reviewed `main`. Post the video in Telegram and submit the form. [Checklist](submission-checklist.md) |
| Mainnet named broadcast, integrated passport backup, downstream release | Out of scope for this pass | The wallet retains native upstream payment behavior for explicit addresses. |

## Independent review

| Perspective | Strongest evidence | Main question or remaining improvement |
| --- | --- | --- |
| Zingo maintainer | Shared guard, unchanged native dependency pins and additive local history | Confirm migration and keychain behavior on Windows and Linux. Split upstream review into bounded patches. |
| Zcash Names developer | Complete typed reads through Nym and list searches performed locally | Add a versioned snapshot when the resolver exposes one. Completeness remains the operator’s claim. |
| Applied cryptographer | Published vector, pinned key and explicit migration acceptance | Independent integration review remains open. The experimental signature protects contact migrations. |
| Privacy protocol engineer | Resolver trace observes no requests during its local searches | Evaluate live timing linkability independently. The fixture measures resolver requests and excludes wallet sync. |
| Non-technical user | Old and current address appear beside a next action | Review accessibility with a screen reader and test language with first-time users. |
| Wallet product founder | Exception queue for recurring payments and a real Testnet receipt | Validate adoption with a real team and record an owner-operated desktop payment. |
| Judge with three minutes | Guided demo, real TXID and one-command check | A published Pages run and the exact final hosted CI would simplify access. |

These are project review perspectives. The results do not represent actual judges or maintainers.
