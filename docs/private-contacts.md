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

## Trust model and enforcement

- The scheduler starts from the opened testnet wallet and an explicit direct-session transport choice. Selection and rechecks read the same in-memory map over IPC. The scheduler is cancelled on a transport or wallet switch and on window close. Redirects and direct fallback from Nym are disabled. Testnet means the pinned testnet endpoint plus native address-network validation. TLS does not prove the server's snapshot reflects chain state.
- The checked reply is an atomic single-page snapshot. `total`, `limit`, `offset`, row schema, uniqueness, expiry format, size and network validation gate publication. A full 500-record page with a reported total greater than 500 fails closed. A typed count cannot reveal a lying server. The observed `expires_at` values are Unix seconds encoded as strings and `none` for a registration with no expiry. Missing, expired, incomplete, stale and unavailable states have separate UI text.
- Verified bindings are encrypted in main-only wallet-scoped settings using the platform protected storage. The existing address book stays a separate set of labels and convenience addresses and stores no verification claim. Choosing a saved name, editing the address book or synchronizing the resolver cannot rewrite the verified address. An unavailable OS encryption backend blocks writes. Discarding a dialog preserves the existing binding.
- The main process checks name, exact recipient, binding and fresh snapshot before asking native code for a proposal. The one-use review binds the open-wallet fingerprint, active chain, ordered outputs, zatoshi amounts, memos, registry revision and exact fee. It is consumed before device authorization and revalidated afterward and after re-proposal. In the native named path, the actual single-step ZIP-321 request must equal the request that produced it. An exclusive proposal slot serializes wallet changes and competing proposal and confirmation IPC. The snapshot and review contain the last observed binding only.
- The trust claim is **Address matches your saved verification**. The resolver can correlate public network metadata with other observations. It can also omit data or retain an old chain view. The wallet cannot attest to a human's identity, key control, the integrity of the independent address channel, or an A → B → A event that occurs between observed snapshots.

## Evidence

| Claim | Command or artifact | Result | Scope or limitation |
| --- | --- | --- | --- |
| Upstream sources and baseline | Clean archive of `c784cc43b8802e73ebe2c9649fcc1a2a379fc0f6`, Jest Send, name and address-book suites | PASS · 270 tests in 7 suites | Focused upstream baseline. Rust release build used the locked native toolchain and dependencies. |
| Requests are invariant under input | `node --test scripts/private-contacts/verify.test.js` · [raw trace](private-contacts-tests.tap) | PASS · five input schedules, three identical requests per schedule | Real loopback HTTP to a synthetic resolver. The deliberately named SDK-shaped control produced distinct bodies. |
| Changed destination blocks payment | Same Node command and patched Send/Confirm Jest suites | PASS · zero guarded test-executor calls on blocked cases, one to B for 250,000 zats after independent verification | Main guard tested with injected proposal and execution boundaries. Renderer tests exercise the Send component with IPC responses. |
| Transport and registry failure handling | Same Node command | PASS · partial data, wrong-network fixture, malformed expiry, unavailable endpoint, timeout error, age, old reply and transport stop | An aborted loopback response verifies real transport cancellation. Native Nym POST/read testing is SKIP because this mode issues no ZNS requests over Nym. |
| Correct client consumes public testnet snapshot | `node scripts/private-contacts-live.js --native` · [live output](private-contacts-live.json) | PASS · 14 rows, native decoder accepted every address, 4,364 response body bytes | Public testnet read only. One request, two distinct in-memory results. Addresses stay out of the artifact. |
| Address language and native/UI regressions | `yarn private-contacts:verify` | PASS · 2,131 tests in 175 suites plus five Node guard tests | The old auto-follow expectations were replaced with changed-address blocking and exact address claim assertions. |
| Isolated Electron runtime | [IPC smoke output](private-contacts-electron.json) | PASS · stale review rejected, B executed once in dry run, offline blocked | Production renderer served in an unpackaged Electron test profile. The harness invokes the production preload channels. On restart the encrypted saved binding was B before a new A → B run. Manual Send interaction remains BLOCKED because the desktop accessibility service did not start. |
| Integrated process connections | [Electron socket observations](private-contacts-electron.json) | PASS · tested resolver received the same three POST bodies with no name fields | Sampled main and Chromium helper TCP/UDP destinations during the separate fixture run. Native networking shares the main process. Other sockets include standard wallet/runtime traffic; encrypted traffic and short-lived sockets are outside the capture. |
| Cost of background downloads | `node scripts/private-contacts/benchmark.js` · [raw samples](private-contacts-benchmark.json) | PASS · 25 runs per size and client | Network scope is the loopback HTTP resolver. No native address validation, TLS, Nym, wallet sync or headers counted in the benchmark. |

## Measured cost

Apple M1 ARM64, macOS Darwin 23.1.0, Node 22.24.0, standalone Node mode, 25 repetitions per cell. The baseline is a model of the existing wallet's per-name path that runs the actual locked SDK 0.12.0 against the same fixture. It forces a fresh named request, matching the old Send recheck. It does not measure the old renderer's debounce or cache. Times are median / p95. Body bytes include request and response, and exclude headers and framing.

| Rows | Snapshot cold ms | Snapshot update ms | Local lookup µs | Snapshot bytes per startup or update | Baseline cold ms | Baseline update ms | Baseline bytes per lookup |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 2.05 / 26.07 | 1.97 / 11.67 | 0.142 / 0.241 | 1,069 | 1.34 / 6.02 | 1.43 / 2.53 | 194 |
| 100 | 1.63 / 10.21 | 1.60 / 2.98 | 0.215 / 0.222 | 9,350 | 1.45 / 3.34 | 1.44 / 7.71 | 194 |
| 500 | 3.17 / 11.34 | 3.05 / 11.60 | 0.259 / 1.148 | 46,550 | 1.98 / 5.85 | 1.63 / 4.46 | 194 |

Each model submitted 50 requests per size (25 startup and 25 updates). The observer counted zero name-bearing snapshot requests and 50 name-bearing SDK requests at each size. Both models sent zero requests in each measured 250 ms idle interval. The highest sampled end-of-iteration JavaScript heap increase was about 3.57 MB. Instantaneous peak and native memory were unmeasured. At one refresh per minute, the calculated background transfer at 500 synthetic rows is 2.79 MB of HTTP bodies per hour. At 14 live rows and 4,364 response bytes, the analogous calculation is about 267 kB (60 × 4,444 bytes); live response sizes vary. These are estimates, independent of the measured idle intervals.

## Internal judging checks

| Area | Provisional score | Evidence and deductions |
| --- | ---: | --- |
| Functionality (30%) | 3/5 | Send integration and guarded dry-run boundaries. Full credit requires a clean, recorded wallet run covering cancellation, re-verification and recovery. |
| Use of Zcash (25%) | 4/5 | ZNS live snapshot plus Zingo's native decoder and proposal APIs. The isolated demo substitutes the executor and fee. |
| Usefulness and creativity (20%) | 4/5 | A recurring-payment scenario with independent address verification. First-use verification and explicit refreshing constraints add friction. |
| Privacy and security (15%) | 4/5 | Full-request loopback evidence and fail-closed recipient checks. Direct connection metadata, trusted snapshots and unobserved application connections limit the claim. |
| Code and documentation (10%) | 4/5 | Reproduction commands, tests, raw measurements and clear boundaries. Submission still needs a reviewed public commit and a Telegram recording. |

Provisional total under the organizers' formula is **74/100**. This is an internal readiness estimate, not a judging result.
