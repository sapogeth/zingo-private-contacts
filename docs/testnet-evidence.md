# Testnet and local payment evidence

The independent live run on `c8988153` confirmed a named payment on public Testnet. The earlier runs below retain their original scope. [Confirmed payment](testnet-payment-evidence.md)

Use three independent evidence types.

- **Live registry.** Run `node scripts/private-contacts-live.js --nym`. It checks the real ZNS testnet listing, native address decoding and distinct local results. The Electron `--live-registry` journey also checks that disabling Nym disables name resolution.
- **Signed update and wallet review.** Run the local synthetic `--signed-updates` Electron journey. It uses genuine Bonsai verification on public fixtures and exercises the existing review and dry-run executor. Native OS dialog selections are set by the harness. For a manual walkthrough choose the files and confirm directly in the wallet.
- **Actual native payment proposal.** Run the funded mock-regtest test below. It creates Orchard and transparent proposals and checks their selected pools. It uses locally manufactured funding and checks the mock mempool remains empty.

```sh
cargo test --locked --release --manifest-path native/Cargo.toml --lib funded_private_contact_proposal_matches_exact_payment_and_never_broadcasts
```

## Rehearsal with a controlled funded testnet recipient

Use a dedicated operating-system account or virtual machine with a clean wallet directory, a testnet lightwalletd that supports NU8, testnet-only funding obtained with authorization, and a ZNS name whose registrant controls both destinations. Create and protect the dedicated recipient signing key separately. The synthetic profile uses a stub payment executor, so run this rehearsal in the ordinary testnet wallet inside the isolated OS account.

1. Check wallet and recipient network, balances, and controlled addresses. Enable Nym. Resolve the name from the live snapshot and independently verify the old address and Bonsai key fingerprint.
2. Leave a named testnet payment review open. Have the controlled registrant update the registration and wait until the complete current Nym snapshot shows the new destination. Keep the old review unconfirmed. Run the old-token rejection entirely in the synthetic harness to avoid authorization against funded state.
3. Sign the address change offline. Select the signed file in Sentinel, check both addresses and capabilities, and explicitly accept. Confirm that the saved destination is now the intended controlled address and the warning is cleared.
4. Create a fresh named review for the agreed amount. Review destination, memo, network and fee. The native named proposal adapter refuses to display a successful review if the ZIP-321 request differs. A shielded-only preference also checks the selected output pool. Cancel this review to finish the non-broadcast rehearsal.
5. Broadcasting a funded testnet transaction and reporting its txid require separate explicit authorization.

This work did not use a controlled published registration, a live funded wallet proposal or a testnet broadcast. The live read returned 22 entries in one Nym request (6,655 response-body bytes, 12.857 seconds). The Electron wallet received a separate live snapshot and stopped name resolution when Nym was turned off. The funded proposal evidence is mock-regtest. [Sanitized results](pq-performance-results.json)

## Local regression results

- `yarn test:run --runInBand --silent` passed all 2,131 tests in 175 Jest suites. `yarn private-contacts:verify` passed 20 Node tests and 271 focused Jest tests.
- `cargo test --locked --release --manifest-path native/Cargo.toml --lib contact_update_tests` passed three tests, including the published vector. The separate funded mock-regtest test passed.
- The production renderer built successfully. The Send, Quick Send, Sentinel, signed update, privacy downgrade, and live registry Playwright journeys passed. The privacy downgrade journey shows the shielded-only policy reject a cryptographically valid update, and a clear warning when the policy is explicitly released.
- The standalone HTML walkthrough and local Performance Lab were exercised. The release CLI generated, exported, signed and verified an isolated test key. The Unix seed file had mode 0600 and was removed after testing.

The public baseline commit passed [GitHub Actions](https://github.com/sapogeth/zingo-private-contacts/actions/runs/50503769516). The updated implementation was verified locally.

## Final judge-readiness pass

The standalone live run returned 22 entries, 6,656 response-body bytes and one Nym request in 21.331 seconds. A separate live Electron test reached the testnet registry and confirmed that disabling Nym stopped name resolution. No public transaction was broadcast. The preceding hosted run for `000cd52c` remains [successful](https://github.com/sapogeth/zingo-private-contacts/actions/runs/50544906499).

| Check | Result |
| --- | --- |
| `node_modules/.bin/jest --runInBand --silent` | 2,138 tests in 177 suites |
| `yarn private-contacts:verify` | 20 Node tests and 271 focused Jest tests |
| `yarn private-contacts:judge` | 3 native Rust checks, 20 Node checks and the 100-contractor scenario |
| `cargo test --locked --offline --release --manifest-path native/Cargo.toml --lib` | 32 native tests passed |
| Clean source archive | `yarn setup`, release Neon addon, release CLI and offline judge command passed with reused Cargo build caches |
| Funded mock-regtest | Exact named-payment ZIP-321 proposal validated, with no broadcast |
| Electron `--signed-updates` and `--privacy-downgrade` | Native validation, rejection of an invalid file, QR and independent replacement, policy warning, stale review and fresh Send and Quick Send reviews |
| Electron `--recovery`, `--sentinel`, `--live-registry` | Protected storage, wallet isolation and restart; 100/97/3 interruption scenario; live registry and Nym-off behavior |
| Chromium `demo-smoke.js` | 1120 px and 375 px, keyboard navigation, reset and aggregate display |
| Recipient and sender helper | Separate folders, dedicated generated key, offline signing, verification and QR output |
| TypeScript, main-process ESLint, formatting, production renderer | Passed |

The first recovery harness attempt used the generic IPC bridge and was refused by its allowlist. The passing repeat used the app's normal native bridge without changing that allowlist. The first modern SDK fixture needed its published `last_action` field and an equivalent set of active registrations. The reported comparison is the passing corrected experiment.
