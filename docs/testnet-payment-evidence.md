# Testnet payment evidence

| Stage | Status | Evidence |
| --- | --- | --- |
| Isolated Testnet wallet and Nym registry | VERIFIED LIVE | [Aggregate read](evidence/testnet-67a50c9.json) and the disposable Electron rehearsal |
| Find a name in the real snapshot locally | VERIFIED LIVE | The live check validated native Testnet encodings and exercised local lookups |
| Independently establish a real recipient's address | BLOCKED | Requires the recipient's independent reference |
| Verify the recipient, amount, memo, fee and selected output pool | VERIFIED OFFLINE | Funded local mock-regtest, using the native proposal and exact ZIP 321 request checks |
| Rehearse the wallet screens and authorization | SIMULATED | Testnet fixture confirmation uses a dry-run executor |
| Funded named payment proposal in public Testnet | BLOCKED | Requires a funded disposable Testnet wallet and independently verified destination |
| Broadcast, confirm and show public Testnet history | BLOCKED | Requires the wallet owner's approval of that one reviewed payment |

**Public transaction ID:** none recorded. **Confirmation:** no public Testnet transaction was authorized for this run. The optional rehearsal opens a separate Testnet-only wallet, uses the real native proposal and defaults to review-only. Its UI shows the actual pools in proposal-output order when a funded proposal succeeds. A changed pool or fee retires that review before execution.

If the owner completes the [rehearsal](live-testnet-walkthrough.md), record the full source SHA, Testnet, the public transaction ID if consented, and the observed confirmation or block height. A Testnet explorer can verify that a transaction is present and confirmed. A shielded transaction ID alone cannot prove the private destination, amount or memo. State those wallet-local checks separately. Keep keys, full personal addresses, wallet files, path names and unrelated history out of the evidence.
