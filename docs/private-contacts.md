# Zingo Private Contacts

## Baseline audit

Clean official Zingo Labs dev checkout at `c784cc43b8802e73ebe2c9649fcc1a2a379fc0f6`. Yarn lock pins Electron 45.6.1 and zcashname-sdk 0.12.0. Cargo.lock pins zingolib-native 0.1.0 and zingolib 9.0.0 at `a71bd053d4d5d177d787066d9abaf2552ec1753d`. Rust stable 1.95.0 is installed. Node 20.19.0 fails the locked @electron/notarize engine check. Setup was retried with Node 22.24.0 and Yarn 1.22.22.

| Entry point | Baseline behavior |
| --- | --- |
| `NameResult.useNameLookup`, `ToAddrBox.pickName`, Dashboard `QuickPanels` | Debounced lookup and selection. `utils/zns.resolveZnsAlias` caches replies for five minutes. |
| Address book `resolveStoredZnsAliases`, Send `ContactPicker` | Startup resolves legacy aliases. Contact picker hands back the address. `recheckZnsContacts.znsContactFor` infers contact provenance from the address or alias. |
| `public/electron.js` `zns:resolve` | Calls SDK 0.12.0 `resolveName`, which puts the name in JSON-RPC params. The wait deadline does not abort the SDK fetch. |
| `ToAddrBox` | ZNS shortcut opens an external explorer URL including the name. There is no automatic ZNS avatar/profile load in this path. |
| `useSendFlow` | Fee quote calls `native.send` and clears its stored proposal. `openModal` bypasses the cache, substitutes a moved address and allows the old address on a network failure. `sendAndFollowNames` then updates the address book after payment. |
| `SendConfirmModal.confirmSend` → `Routes.runRPCSendTransaction` → `RPC.sendTransaction` | Pre-authorizes device presence, constructs outputs with amounts and memos, stops sync, calls `native:send`, then `native:confirm`. Rust `send` constructs the ZIP-321 request and stores the proposal. Rust `confirm` invokes `send_stored_proposal(true)`; no name or contact state reaches either boundary. |
| `native:init_*` and `native:deinitialize` | Main process controls replacement of the open native wallet. `openWalletUfvk` and wallet fingerprint already exist in main for wallet-scoped storage. |

Published SDK tarballs inspected. Version 0.12.0 uses `resolve` with a query. Version 0.19.0 starts a direct `resolve` with empty params in its constructor and refreshes every 30 seconds. Its typed `list_names` returns `items`, `total`, `limit` and `offset`. Both use HTTPS POST. A live probe against the SDK testnet endpoint returned HTTP 200 and 13 registrations by both methods. The typed reply reported 13 total and one item with a one-item limit. Network identity comes from the pinned endpoint and native decoding of returned addresses. Transport-level Nym support requires a separate integration.

Sources [Zingo PC](https://github.com/zingolabs/zingo-pc) · [SDK](https://www.npmjs.com/package/zcashname-sdk) · [Organizer rules and README template](https://buildz.cash/) · [Challenge](https://buildz.cash/challenge/zingo) · [Submission form](https://buildz.cash/submit).

## Current implementation

### Transport and consistency

The pinned Zingolib uplink exposes a Nym-only GET for price lookups. ZNS requires a POST. The new native adapter uses the same Zingo-managed Nym transport implementation with a separate client lifecycle. It sends bounded JSON-RPC listing requests to a fixed testnet endpoint. It keeps Mozilla-root TLS verification, disables TLS resumption and has no redirect handler or direct transport. The main process stops the client and invalidates reviews when the wallet changes or the user switches Nym off. Explicit address sending retains Zingo's existing transport choices.

The upstream SDK already has a cache-based local resolver. Its 0.19.0 constructor initiates a direct fetch and owns its timer and fallback policy. This adapter keeps the upstream lockfile's SDK 0.12.0 for compatibility and models that release's per-name lookup in the benchmark. The new project contribution is the combination of fixed-route snapshot fetching, wallet-scoped verified bindings, and intent enforcement through the final proposal.

The adapter validates row totals, offsets, limits, exact page lengths, duplicates, expiry and address network. For multipage responses it scans forward then rechecks every page in reverse order. A partial response never replaces the previous snapshot and a known failure closes the payment path. A public testnet probe using limit 1 confirmed offsets 0 and 1 both returned one row and reported the same total of 14. The provider supplies no pinned listing revision. The double pass can detect observed disagreements, with 10,000 rows, 2 MiB per page and 8 MiB across both passes as hard limits. It cannot eliminate server-side inconsistency or detect unobserved A → B → A. There is no incremental or ownership-history claim. The live Nym scheduler runs every 90 seconds, allows up to 180 seconds for collection and expires observations after four minutes. Each native request has a 45-second deadline.

### Saved verification and proposal

Electron main owns a protected, wallet-scoped address record separate from address-book labels. The user must enter the full address from an independent channel. A one-use review binds the renderer window, wallet, network, normalized name, address, exact zatoshi amount, memo, fee and observed snapshot revision. Electron checks the same intent after authorization and after preparing the final proposal. Rust compares the actual proposed single-step ZIP-321 request with the reviewed request before it can be submitted. Raw explicit-address payments retain the wallet's existing path. Rechecking a label, discovering a new address or fetching a snapshot never rewrites the verification.

The displayed claim is **Address matches your saved verification**. The address check cannot prove identity or key control. Nym routes the resolver exchange through an exit. The directory and infrastructure still have network visibility, and the project makes no general anonymity claim.

## Final review baseline

Started from public main and local HEAD `70b81200702ac212eb7003d1374056d6af414de5` with a clean working tree. Checked on Apple M1 ARM64, macOS 14.1.1 (Darwin 23.1.0), Node 22.24.0, Yarn Classic, Electron 45.6.1 and Rust 1.95.0. Before renderer changes, 2,131 Jest tests passed in 175 suites. GitHub reported success for the original CI workflow at the starting SHA. The revised workflow runs the focused Node suite and the local native proposal test as explicit job steps, alongside the existing Jest and LavaMoat gates. [Baseline GitHub Actions run](https://github.com/sapogeth/zingo-private-contacts/actions/runs/50475408892)

The desktop UX tests use a fresh synthetic profile. Profile creation reads the testnet lightwalletd tip. The controlled registry and dry-run executor are loopback fixtures. The dedicated Node and mock-regtest CI tests use loopback only. Live Nym checks are manual. Repeated refreshes decode each distinct address once and reuse previous snapshot validation where possible. After a known failure or wallet change, the next snapshot is validated again. This reduces decoder work and preserves the same resolver traffic.

## Evidence

| Check | Evidence | Scope |
| --- | --- | --- |
| Protected live read | [Nym testnet read](private-contacts-nym.json) | One request, 16 rows, 4,938 response-body bytes and two distinct local results. The actual Zingo native decoder checked every row. The standalone run took 5.666 seconds. A live 10,000-row Nym run was outside this measurement. |
| Live wallet transport | [Electron result](private-contacts-nym-window.json) | A live testnet snapshot reached the Electron wallet. Turning Nym off in this isolated run changed lookup to disabled. |
| Name independence | [Controlled server trace](private-contacts-tests.tap) | Idle, Alice, Bob, absent name and saved-contact recheck produce the same requests. The deliberately named positive control differs. |
| Adversarial state and scale | [Node tests](../scripts/private-contacts/verify.test.js) | 500, 501 and 10,000 rows, incomplete pages, duplicates, changes at a stable total, transport cancellation, stale replies, restored availability, two IPC owners, amount mutation, wallet switch, changed fee and memo, registration expiry, double confirmation and the A → B → A observation limit. |
| GUI | [Playwright run](private-contacts-ui.json) and [changed-address screenshot](private-contacts-ui.png) | Send and Quick Send in sandboxed Electron with the production renderer. Both runs request the minimum 1150 × 600 wallet window and check input focus, full address layout, outage, restart persistence and isolated dry-run execution. The fixture observed five identical POST bodies per run. |
| Native payment proposal | [Regtest test](../native/src/private_contact_proposal_test.rs) and [test output](private-contacts-regtest.txt) | A locally funded mock wallet builds a real proposal. Exact recipient, network, amount, memo and fee are checked. The test clears the original proposal and prepares a different one. The test does not sign or broadcast a payment. |
| Original baseline | [Baseline and suite summaries](private-contacts-suite.txt) | General regression tests are separate from the targeted private-contact evidence. |
| Earlier IPC and socket capture | [Original fixture capture](private-contacts-electron.json) | Historical evidence from the first commit's isolated fixture. The live Nym read and the current Playwright checks are reported separately. |

## Synthetic comparative benchmark

Apple M1 ARM64, Darwin 23.1.0, Node 22.24.0, 25 repetitions per client and size. The control runs the exact locked SDK 0.12.0 per-name call against the same local HTTP fixture. Both paths make an initial call and an update in every repetition. Values below are median / p95; transferred bytes are request and response bodies, excluding headers, TLS, DNS and Nym framing.

| Rows | Snapshot cold ms | Snapshot update ms | Local lookup µs | Snapshot requests / bytes per cycle | Baseline cold ms | Baseline update ms |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 2.71 / 17.61 | 2.87 / 8.53 | 0.212 / 0.420 | 1 / 1,069 | 0.87 / 4.40 | 0.91 / 10.17 |
| 100 | 1.16 / 3.87 | 1.14 / 2.34 | 0.195 / 0.221 | 1 / 9,350 | 1.79 / 3.05 | 1.67 / 4.37 |
| 500 | 1.27 / 1.63 | 1.41 / 2.06 | 0.153 / 0.246 | 1 / 46,550 | 0.65 / 1.47 | 0.66 / 1.38 |
| 501 | 9.75 / 27.11 | 10.30 / 31.36 | 0.228 / 0.393 | 4 / 93,614 | 0.79 / 3.33 | 0.80 / 2.73 |
| 1,000 | 4.78 / 9.65 | 5.06 / 7.97 | 0.160 / 0.302 | 4 / 186,432 | 0.67 / 3.32 | 0.72 / 6.40 |
| 10,000 | 50.95 / 104.36 | 45.57 / 171.47 | 0.192 / 0.458 | 40 / 1,884,484 | 0.25 / 0.37 | 0.25 / 0.39 |

The baseline used 194 body bytes per fresh named lookup and sent 50 name-dependent requests per size. The snapshot client sent zero name-dependent requests. Both made zero requests in the 250 ms observed idle window. The highest sampled JS heap usage was 80.1 MB at 10,000 rows. This is an endpoint sample, not process RSS or a measured peak. At 90 seconds per refresh, the 10,000-row synthetic model would transfer 75.4 MB of bodies per hour if every refresh finished. Every benchmark cell completed all 25 initial and 25 update calls. The standalone live Nym observation measured one 16-row request. [Raw benchmark samples](private-contacts-benchmark.json)

Source references [Zingo PC](https://github.com/zingolabs/zingo-pc) · [ZNS TypeScript SDK](https://www.npmjs.com/package/zcashname-sdk) · [Nym desktop SDK](https://zcash-sdk.nym.com/platforms/) · [Playwright Electron](https://playwright.dev/docs/api/class-electron).

## Independent readiness assessment

- **Wallet maintainer:** The change stays within Send, Quick Send, the preload boundary and native proposal checking. Ordinary address payments keep the upstream path. Named sends are testnet-only.
- **Privacy researcher:** The controlled resolver gets the same scheduled POST bodies. The real Nym read validates transport interoperability. TLS and Nym do not authenticate the registry state or establish complete anonymity.
- **Product engineer:** The full-address comparison, keyboard focus and verification wording make the recurring-payment failure understandable. Users still need a trusted side channel.
- **QA engineer:** CI covers the Node and Rust gates. The two Electron scenarios are reproducible manually with a synthetic profile. The new GitHub workflow requires a published commit for a hosted run.
- **Competition judge:** The project focuses on address continuity and proposal integrity for recurring payments. The independently documented [Zeno project](https://github.com/ToxGL/zingo-pc) focuses on a broader set of name and profile workflows. These are different product choices.

| Official criterion | Score / 5 | Weighted points | Evidence or deduction |
| --- | ---: | ---: | --- |
| Functionality | 5 | 30 | Both native wallet screens complete the synthetic recurring payment flow and recover from a resolver outage. |
| Use of Zcash | 5 | 25 | Native testnet decoding, live ZNS delivery over Nym and a funded mock-regtest ZIP-321 proposal. |
| Usefulness and creativity | 4 | 16 | Independent verification preserves recipient address continuity. Local ZNS cache behavior already exists in the SDK. |
| Privacy and security | 4 | 12 | No selected name reaches the shared resolver. Snapshot consistency has no server-pinned revision and large live snapshots are unmeasured. |
| Code and documentation | 4 | 8 | Reproducible commands, raw samples and native checks. The updated hosted CI run and final video are pending. |
| **Total** | | **91 / 100** | Internal readiness estimate, not a judging result. |

[Official rubric](https://buildz.cash/) · [Participant guide](https://hackmd.io/@zec/zbwmd).
