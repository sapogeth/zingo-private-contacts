# Evidence index

Start here during judging. The measurements state when and how they were produced. Use the check output or raw JSON for the precise scope of each claim.

| Claim | Status | Open |
| --- | --- | --- |
| Both public registries can be read through Nym and searched locally | VERIFIED LIVE | [Mainnet](evidence/mainnet-67a50c9.json) · [Testnet](evidence/testnet-67a50c9.json) |
| Network switch and Nym-off isolate the active snapshot; Mainnet named execution is refused | VERIFIED LIVE | [Electron observations](mainnet-evidence.md) |
| Shared page bounds and inconsistent-page rejection | VERIFIED OFFLINE | [Registry tests](../scripts/private-contacts/verify.test.js) |
| Independent enrollment, Bonsai v0.4.0 published vector, verified update and downgrade block | VERIFIED OFFLINE | [Protocol fixtures](../native/src/contact_update/tests.rs) · [Wallet screenshots](screenshots/README.md) |
| Exact native proposal outputs, fee and actual selected pools | VERIFIED OFFLINE | [Funded mock-regtest](../native/src/private_contact_proposal_test.rs) |
| Public Testnet payment and confirmation | BLOCKED | [Payment evidence and owner steps](testnet-payment-evidence.md) |
| 100 contractors and zero search-specific requests | VERIFIED OFFLINE | [Aggregate](../demo/data/business.json) · [Business check](../scripts/private-contacts/business-scenario.js) |
| Browser wallet, contractor queue, policy rejection | SIMULATED | [One-file launch instructions](../README.md#5-running-the-project) |
| Timing for fingerprint, signature, file parsing and staging | VERIFIED OFFLINE | [Raw 120-sample run](evidence/benchmark-67a50c9.json) · [Timing scope](performance.md) |
| Funded Mainnet proposal | IMPLEMENTED BUT UNVERIFIED | [Capability matrix](mainnet-readiness.md) |
| Mainnet named transaction execution | OUT OF SCOPE | [Mainnet constraints](mainnet-readiness.md) |
| Hosted CI on published `67a50c92` | VERIFIED OFFLINE by CI | [GitHub Actions](https://github.com/sapogeth/zingo-private-contacts/actions/runs/50593446310) |

The two live raw outputs were collected without source edits at the exact published SHA **67a50c92d5b7ab2cc9b992090ad8e97a9c5e5029**. The benchmark's output uses the driver blob; the manifest records the clean Git revision and the actual command. The original working-tree measurements and their metadata remain in [Mainnet results](mainnet-results.json) and [historical application results](contact-application-results.json).

See the [SHA-256 manifest](evidence-manifest.json) and [checksum list](evidence/SHA256SUMS). From the repository root run `shasum -a 256 -c docs/evidence/SHA256SUMS`.
