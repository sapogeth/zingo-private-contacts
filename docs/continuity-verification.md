# Continuity release verification

The reviewed public baseline is `6a455067`. Local verification for the finished implementation is recorded against clean source `c810d843` unless an artifact identifies another source. Evidence files are added in a separate commit with SHA-256 digests.

| Check | Observed outcome |
| --- | --- |
| Default judge command | PASS. Four published-vector and native contact checks, 23 Node cases, funded mock-regtest and the 100-contractor fixture. Live registry is a separate run. |
| Testnet and Mainnet Nym reads | PASS. 30 and 439 valid addresses respectively, one request for each complete snapshot. [Testnet](evidence/continuity-testnet-c810d843.json) · [Mainnet](evidence/continuity-mainnet-c810d843.json) |
| Funded Electron review | PASS on `05e3d574` with the modified rescan harness and documentation. The clean repeat paused before review because the copy did not report enough confirmed shielded funds. [Review and precise provenance](evidence/funded-electron-c810d843.json) |
| Electron fixture regressions | PASS for Sentinel, signed updates and Quick Send. Two distinct B and A observations, restored-address warning after restart and stale payment review rejection. The Quick Send assertion targets visible address fields. [Capture](screenshots/observed-contact-history.webp) · [Per-run revisions](evidence/continuity-electron-fixtures-c810d843.json) |
| Rust release library | 33 passed with an isolated temp directory and one test thread. An earlier shared-temp run hit a stale file in the upstream lock-discipline fixture. The underlying native library was unchanged. |
| TypeScript, renderer and main ESLint, formatting | PASS for TypeScript, main lint and changed renderer paths. |
| Production renderer and LavaMoat | PASS, including unchanged generated LavaMoat policy. |
| Browser demo | PASS for eight journeys, keyboard interaction, the contractor queue, standalone file access and Pages subpath hosting at 320, 375 and 1120 px. |
| Focused Jest | 170 tests in four suites for Send, confirmation, Address Book and contact localization. |
| New live desktop send | REQUIRES OWNER. Review used preview-only mode. The separate 0.0025 TAZ payment in the historical evidence remains confirmed. |

```sh
yarn private-contacts:judge
yarn private-contacts:judge --evidence
yarn --silent private-contacts:mainnet-check --warm --json
yarn --silent private-contacts:mainnet-check --testnet --warm --json
node scripts/private-contacts/public-demo-check.js
```

[Exact benchmarks and inputs](performance.md) · [Protected-history and wallet limitations](limitations.md)
