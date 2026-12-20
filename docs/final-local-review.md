# Final local review · 20 December 2026

Tested source `a7535ec3365dc7c9e8bbd3a89cf1e37bdb649dc9`. The [manifest](evidence/a7535ec3/manifest.json) and this report are a separate documentation revision. Run `node scripts/private-contacts/judge.js --evidence` for file integrity. Follow the [judge guide](judge-guide.md) for execution. The public site and [Ubuntu build](https://github.com/sapogeth/zingo-private-contacts/actions/runs/50633635845) were checked at cc3c6f3c. The Ubuntu run includes native compilation, tests and a local funded proposal. The revised workflow and manual Xvfb step await hosted verification.

## Six review passes by the implementing agent

| View | Evidence | Remaining concern |
| --- | --- | --- |
| First-time visitor | [Eight widths, keyboard, zoom, four WASM examples](evidence/a7535ec3/browser.txt). The homepage leads to a one-minute simulation. | An automated axe scan covered one state. Screen reader, Safari and physical phone checks remain open. |
| Zingo engineer | [Extracted rehearsal](evidence/a7535ec3/desktop.json) enforced stale-review rejection, a policy block, fresh review and restart persistence. [Mock proposal](evidence/a7535ec3/judge.txt) tested native payment construction separately. | The ZIP is a local automation fixture. The old app bundle failed library validation. [Packaging notes](experimental-release.md) |
| Cryptography integration | Native and WASM accepted two signed records and rejected six negative inputs. Expiry is a separate decision. [Native samples](evidence/a7535ec3/benchmark.json) give 0.144 ms median signature verification and 0.290 ms staging over 120 synthetic samples. | One independently pinned experimental key. A signature proves neither identity nor name ownership. No consensus change or general protection for transactions. Browser timings include different work and timer granularity. |
| Privacy | [Mainnet](evidence/a7535ec3/main.json) and [Testnet](evidence/a7535ec3/test.json) each used one Nym request per snapshot and no direct fallback. Local lookups followed validation. | Timing, pagination and an inconsistent registry view remain possible. Changes between snapshots may be missed. Lost protected trust needs independent reenrollment. |
| Operator | 97 unchanged contractors and three exceptions, zero extra resolver queries. | Synthetic workflow. No bulk execution or multiple approvers. |
| Judge | [Earlier Testnet payment](testnet-payment-evidence.md) and current read-only network evidence have separate provenance. | The original public payment used a Node harness. Desktop execution here is simulated. Mainnet named execution stays disabled. |

Local tests passed in 177 Jest suites (2,139 tests, existing React act warnings), 25 Node tests including the 23 continuity tests, four Rust contact tests and one funded mock proposal. The release CLI and production renderer built locally with existing caches. TypeScript, main-process lint and LavaMoat policy comparison passed.

Under the [published weights](https://buildz.cash/#rules), a conservative estimate is 85/100. Functionality 4/5, use of Zcash 5/5 for the native integration, real Testnet receipt and both networks, usefulness 4/5, privacy 4/5, code and documentation 4/5. The largest deductions concern desktop distribution, lack of a recorded end-to-end desktop broadcast, and independent enrollment and recovery friction. This is a self-assessment.

The locked incremental Neon build loaded successfully. Its SHA-256 begins fa59b90f and the existing rehearsal addon begins 0ae93362. Both accepted the signed example and rejected the other key, modified data and malformed input with identical classifications. Byte reproducibility remains unverified.
