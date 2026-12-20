# Evidence index

[Final sprint review](final-sprint-verification.md) · [Final sprint manifest](evidence/a4dff8e1/manifest.json) · [Desktop Testnet receipt](testnet-payment-evidence.md#desktop-send-payment-on-20-december)

[Local verification at a7535ec3](final-local-review.md) · [Evidence manifest](evidence/a7535ec3/manifest.json) · [Earlier verification report](build-weekend-verification.md) · [Independent verifier](contact-verifier.md) · [Latest funded previews](evidence/preview-adecd142.json)

Start here during judging. [Continuity readiness](continuity-readiness.md) · [Privacy Observatory](privacy-observatory.md) · [Final video script](final-video-script.md) · [Upstream proposal](upstream-proposal.md) The measurements state when and how they were produced. Use the check output or raw JSON for the precise scope of each claim.

| Claim | Status | Open |
| --- | --- | --- |
| Both public registries can be read through Nym and searched locally | VERIFIED LIVE | [Mainnet](../demo/data/main-16404c03.json) · [Testnet](../demo/data/test-16404c03.json) |
| Network switch and Nym-off isolate the active snapshot; Mainnet named execution is refused | VERIFIED LIVE | [Electron observations](mainnet-evidence.md) |
| Shared page bounds and inconsistent-page rejection | VERIFIED OFFLINE | [Registry tests](../scripts/private-contacts/verify.test.js) |
| Independent enrollment, Bonsai v0.4.0 published vector, verified update and downgrade block | VERIFIED OFFLINE | [Protocol fixtures](../native/src/contact_update/tests.rs) · [Wallet screenshots](screenshots/README.md) |
| Exact native proposal outputs, fee and actual selected pools | VERIFIED OFFLINE | [Funded mock-regtest](../native/src/private_contact_proposal_test.rs) |
| Funded Electron Testnet preview to a real name | VERIFIED LIVE | [Read-only review](screenshots/funded-adecd142.webp) · [Execution and repeat scope](evidence/preview-adecd142.json) |
| Protected continuity timeline in Electron | VERIFIED OFFLINE | [Restored contact capture](screenshots/observed-contact-history.webp) · [Fixture results](evidence/continuity-electron-fixtures-c810d843.json) |
| Public Testnet named payment and three confirmations | VERIFIED LIVE | [Wallet verification](testnet-payment-evidence.md) · [Explorer](https://testnet.zcashexplorer.app/transactions/26be220ae80f3a4a38caf699c069d5f179d36c92ec8a70e109b8d9d5604949ac) · [Raw evidence](../demo/data/testnet-payment-c898815.json) |
| 100 contractors and zero search-specific requests | VERIFIED OFFLINE | [Aggregate](../demo/data/business.json) · [Business check](../scripts/private-contacts/business-scenario.js) |
| Public WASM verifier | VERIFIED OFFLINE | [Public examples and verification scope](contact-verifier.md) |
| Browser wallet, contractor queue, policy rejection | SIMULATED | [One-file launch instructions](../README.md#5-running-the-project) |
| Timing for fingerprint, signature, file parsing and staging | VERIFIED OFFLINE | [Raw 120-sample run](../demo/data/bench-16404c03.json) · [Timing scope](performance.md) |
| Historical judge command and earlier local gates | VERIFIED OFFLINE | [Component results and timing](evidence/judge-3aecf1f.json) · [Test inventory](evidence/verification-3aecf1f.md) · [Judge guide](judge-guide.md) |
| Funded Mainnet proposal | IMPLEMENTED BUT UNVERIFIED | [Capability matrix](mainnet-readiness.md) |
| Mainnet named transaction execution | OUT OF SCOPE | [Mainnet constraints](mainnet-readiness.md) |
| Hosted CI on published `faa808b5` | VERIFIED LIVE | [GitHub Actions](https://github.com/sapogeth/zingo-private-contacts/actions/runs/50614984892) |

Historical registry and benchmark results include clean implementation **3aecf1fd064a62a1a95316807e26caa0edb14592**. The separate evidence commit adds the results after measurement. The earlier clean run and the original working-tree measurements remain available with their recorded provenance. [Recorded network runs](mainnet-evidence.md) · [Historical application results](contact-application-results.json)

[Earlier continuity report](continuity-verification.md) includes fresh clean-revision Nym samples, application benchmarks, and the test matrix.

See the [SHA-256 manifest](evidence-manifest.json) and [checksum list](evidence/SHA256SUMS). From the repository root run `shasum -a 256 -c docs/evidence/SHA256SUMS`.
