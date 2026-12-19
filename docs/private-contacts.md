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

The upstream SDK already has a cache-based local resolver. Its 0.19.0 constructor initiates a direct fetch and owns its timer and fallback policy. This adapter keeps the upstream lockfile's SDK 0.12.0 for compatibility and models that release's per-name lookup in the benchmark. The project contribution combines fixed-route snapshot fetching, verified bindings, proactive contact monitoring and intent enforcement through the final proposal.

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

## Contact Sentinel and Privacy Lab

### State and persistence

Electron main compares previously verified names with each complete, decoded snapshot before the registry publishes it. A differing address, expired registration or absent name sets an interruption bit beside the independently verified address. Returning to that address displays **Previously observed address change** and blocks named payment review until the user supplies the current address through independent verification. **Remove saved verification** deletes the binding and monitoring record. Address Book labels and manual address payments retain their existing paths.

Legacy encrypted address strings remain readable. Each record stores the saved address and, when needed, one interruption bit. The existing per-wallet testnet bucket uses Electron `safeStorage`; plaintext fallback is disabled. The bucket holds at most 10,000 saved records. Switching wallets clears the decrypted cache. Several observations in one snapshot share a single encrypted write, and repeated identical observations require no write. On a write error, main blocks the registry and retries pending warnings in memory even if the next snapshot restores the address. A process exit before a failed write can be retried loses that unsaved observation.

| Snapshot or record state | Named payment result |
| --- | --- |
| Fresh snapshot, saved address matches, no interruption | Eligible for a new payment review |
| Fresh snapshot, different address | Independent verification required |
| Fresh snapshot, absent name or expired registration | Payment paused while the registration is unusable |
| Fresh snapshot, saved address returned after an interruption | Independent verification required |
| Fresh snapshot, no saved address | First independent verification required |
| First snapshot pending, sync disabled, registry unavailable, outdated or incomplete, or protected storage failed | Payment paused |

The Overview reads the main process via local IPC. It reports registry recency separately from contact flags and omits positive match counts when live data is unavailable. The Dashboard uses the same summary. Discreet mode hides names and counts. The review guard rechecks the interruption flag, wallet and snapshot revision at execution. Its native ZIP-321 verification remains in place.

### Trust and observation boundaries

TLS and Nym protect the connection to the configured resolver. The resolver can still return a valid-looking but inaccurate chain view. Zingo checks consistency and binds what the user independently verified. The signal concerns an address, and who owns or controls it is outside this check. The resolver can observe common snapshot requests from a Nym exit, and this design makes no general anonymity claim. Local wallet and OS compromise are outside the protected-storage model. Sentinel observes complete snapshots accepted while the wallet is running. Any transition entirely between two accepted snapshots is invisible.

### Reproduced data sets

The baseline for Sentinel was local HEAD and public `main` at `4a0c817d41cd835f028751509b6ee4329e9a0077`. The baseline full Jest run passed 2,131 tests in 175 suites. The public tip’s last observed hosted run passed. The updated CI job invokes all deterministic Node tests, including the actual locked SDK’s loopback requests and Sentinel’s restart, wallet isolation, storage failure and one-use review cases. [Baseline GitHub Actions run](https://github.com/sapogeth/zingo-private-contacts/actions/runs/50481081836)

| Scope | Observed behavior |
| --- | --- |
| Live public testnet over Nym | 16 records and two distinct local results after native decoding, in one request with 4,938 response-body bytes. |
| Synthetic Electron wallet | 100 initial matches, then 97 matches and three flags after the observed address changes. The restored flag survived restarting Electron. The old review was rejected before a fresh review ran the isolated executor. |
| Privacy Lab on loopback | Locked SDK 0.12.0 sent two `resolve` requests carrying `alice` and `bob` (138 request and 246 response body bytes). The shared run sent three `list_names` requests and zero name queries (240 request and 28,965 response body bytes). The local path resolved two names and scored 97 matches with three warnings. Registry requests were identical with zero or 100 monitored contacts. |
| Local funded mock-regtest | The native test compares a real proposal to the reviewed ZIP-321 request and rejects altered values, with no signing or broadcast. |

The Privacy Lab server records fixture RPC bodies only. It runs on loopback, outside the wallet renderer, and uses synthetic data. Browser and CLI timings are independent runs. The report includes body bytes and omits TLS, Nym, HTTP headers and network metadata. [Privacy Lab raw results](contact-sentinel-privacy-lab.json) · [Current live result](contact-sentinel-nym.json)

The complete local Jest run passed 2,131 tests across 175 suites. The focused command passed 15 Node checks and 271 Jest tests across seven suites. The production renderer built successfully, and the funded mock-regtest proposal test passed. Send, Quick Send and Sentinel each passed in an isolated synthetic profile with one dry-run per payment scenario. See the [README](../README.md#verify-and-measure) for the exact commands.

### Sentinel performance

Apple M1 ARM64, macOS 14.1.1, Node 22.24.0. The benchmark uses 10,000 synthetic registry records over 20 pages, with the forward and reverse passes. Local registry collection and decoding of the page envelopes took **17.26 / 78.10 ms** for unchanged data and **16.41 / 36.34 ms** for updated data. Separately, native validation of 250 distinct testnet addresses took **3.68 / 29.20 ms**. Each pair reports median / p95 across 30 observations. Registry collection used in-process page responses, so the times exclude HTTP, Nym and native address validation.

| Monitored | Batched local lookup | Unchanged comparison | Changed comparison | Overview state | In-memory persistence codec |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 0.005 / 0.016 | 0.012 / 0.106 | 0.015 / 0.075 | 0.011 / 0.036 | 0.015 / 0.027 |
| 100 | 0.025 / 0.057 | 0.026 / 0.155 | 0.106 / 0.245 | 0.059 / 0.227 | 0.068 / 0.144 |
| 500 | 0.132 / 0.555 | 0.087 / 0.241 | 0.574 / 1.563 | 0.371 / 0.873 | 0.381 / 1.034 |
| 1,000 | 0.277 / 0.851 | 0.412 / 0.825 | 1.689 / 4.723 | 0.700 / 1.777 | 0.908 / 2.387 |

All table cells use milliseconds, median / p95, 30 samples each. Lookup batches use the registry’s local lookup path. Overview state includes per-contact lookup and construction of the summary. Changed comparison excludes the measured persistence codec, which measures a JSON round trip in memory. The unchanged comparisons caused zero writes. The changed comparisons wrote once per accepted snapshot; each changed sample exercised all monitored contacts. There were 2,440 in-process page reads for the scheduled samples and zero added by monitoring. RSS was 64.7 MB before sampling and 144.5 MB at the final measurement. Used JS heap was 14.1 MB and 32.5 MB at those same points. These are samples of the whole benchmark process. [Raw Sentinel samples](contact-sentinel-benchmark.json)

For a separate protected-write benchmark, the real Electron process encrypted a synthetic bucket with `safeStorage` and atomically replaced a temporary file. Serialization, encryption and file replacement took **0.252 / 0.552 ms** at 10 contacts, **0.367 / 0.502 ms** at 100, **0.658 / 3.041 ms** at 500 and **0.631 / 0.920 ms** at 1,000 (median / p95, 30 samples each). This measures the storage primitives in the isolated synthetic profile. A real wallet's settings file includes unrelated data and can have different write costs.

Clicking Dashboard’s Address Book entry and waiting for the 100-contact overview to show took **78.7 / 206.4 ms** (median / p95, seven Playwright samples in Electron at 1150 × 600). That timing includes route navigation, IPC and renderer visibility checks. The same scenario checked keyboard access, discreet mode, restart persistence, rejection of the old review and exactly one dry-run. The live Electron scenario also received a Nym snapshot and verified that name lookup stopped after switching Nym off. [Electron samples](contact-sentinel-electron.json) · [Address Book capture](contact-sentinel.png)
