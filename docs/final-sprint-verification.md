# Final sprint verification · 20 December 2026

The sprint started at `3816be9d32a59c312b9b8b525eaa4f6ec1818044`. The clean tested wallet source is `a4dff8e1ee8e00d741a6ccf47b8f668c4f33222c`. This report, public demo evidence and updated test assertions follow it in a separate commit. [Machine-readable manifest](evidence/a4dff8e1/manifest.json) · [Scope and trust model](trust-model.md)

| Review | Status | Evidence and remaining work |
| --- | --- | --- |
| Desktop distribution | VERIFIED locally | The unpacked Apple Silicon demo ran from a fresh extraction with stock Electron 45.6.1 and a clean native build. The smoke test captured the fresh review and checked direct native broadcast refusal. The local ZIP digest is `6f13b3abf051689bba7724d0551bb460e143af03e6a537e1a48d759fadeb65f3`. Developer ID, notarization, public distribution and another Mac remain unverified. [Archive instructions](experimental-release.md) |
| Clean installation | VERIFIED on macOS arm64 | Fresh source directory and dedicated dependency caches. First locked JS install took 1:25 and revealed missing Electron runtime after setup. Explicit installation of the pinned runtime resolved it. Rust and Neon completed in 46:25 wall time from dependency fetch through link, release CLI in 2:54, production renderer in 49 seconds and full judge command in 2:05. This run used installed Node 22.24.0, Yarn 1.22.22, Rust 1.95.0 and Apple Command Line Tools. [Setup](judge-guide.md#technical-review) |
| Actual Desktop Testnet send | VERIFIED | Owner authorized one payment from a disposable Testnet wallet. Send and Quick Send reviewed the same proposal after the saved address and Shielded Only setting were rechecked. Actual Send transmitted and both wallets confirmed. ZecBlock reported the canonical block, public fee and Ironwood bundle. [Receipt and screenshots](testnet-payment-evidence.md#desktop-send-payment-on-20-december) |
| Contact lifecycle and privacy | VERIFIED | Retry on protected-storage recovery preserves updated keys and policy. A change to shielded requirements invalidates a still-compatible payment review. Isolated fixtures tested a restored address, stale review, signed update, privacy refusal, fresh review and restart. [Three fixture runs](evidence/a4dff8e1/electron-fixtures.json) |
| Verifier | VERIFIED | Same pinned Bonsai library and format. Native CLI and WASM agreed on two signed fixtures and ten negative inputs, including unknown scheme and revision. Browsers separately show wallet eligibility as unevaluated. Independent key enrollment is required. [Integration and scope](bonsai-contact-updates.md) |
| Live privacy checks | VERIFIED | 439 Mainnet and 31 Testnet entries, one call per snapshot, Nym with no direct fallback. Local lookup does not ask the registry for a name. Registry timing and snapshot gaps remain visible. [Mainnet](evidence/a4dff8e1/network-main.json) · [Testnet](evidence/a4dff8e1/network-test.json) |
| CI | VERIFIED for prior published SHA | Ubuntu 24.04 Actions completed on `3816be9d`. The manual graphical step was skipped on the push. The current sprint's hosted run is pending publication. The revised workflow offers an explicit clean cache run. [Ubuntu run](https://github.com/sapogeth/zingo-private-contacts/actions/runs/50638287638) |
| Website | VERIFIED locally | Chromium, Firefox and WebKit, eight widths and keyboard navigation across the demo. The earlier hosted release also passed in Electron Chromium. The new receipt is locally tested. The axe scan covered one state and no screen-reader test was run. |
| Recording | IMPLEMENTED BUT UNVERIFIED | The 90-second narration and 2:45 extended script are prepared. Actual fixture and live review screenshots exist. The final edited video and submission still require owner action. [Core script](core-video-script.md) |

## Regression results

Jest passed 2,139 tests in 177 suites with existing React `act` warnings. All 26 Node tests passed. The clean native run passed four Rust contact tests and one funded mock proposal. The isolated Electron suite passed all three modes. Native CLI and WASM parity passed. TypeScript, main-process lint, production build and static assets passed. Hosted graphical smoke was skipped on the previous push. The independent visual review covered the recorded wallet and browser screenshots.

## Timing

Median and p95 in milliseconds, 120 samples on Apple M1. The two benchmark runs were recorded separately and the sprint run shared the machine with other tests. They provide observed timings, with no claim of an optimization. The browser bench discloses binary size, WASM linear memory and cold instantiation separately.

| Native stage | Previous median / p95 | Sprint median / p95 |
| --- | ---: | ---: |
| Signature verification | 0.144 / 0.151 | 0.183 / 0.336 |
| Full in-memory staging | 0.290 / 0.325 | 0.525 / 1.374 |

The local Chromium WASM bench recorded 0.80 ms median and 0.90 ms p95 for 30 warm checks. Instrumented WASM compilation and instantiation took 0.80 ms in that run. The binary measured 141,887 bytes and the linear memory measured 1,179,648 bytes after verification. The benchmark input used 15,988 bytes. These browser timings use a different workload and timing resolution from native verification. The native funded proposal round trip in the authorized desktop review took 3.53 ms. [Native data](evidence/a4dff8e1/native-bench.json) · [Chromium output](evidence/a4dff8e1/browser-local.txt)

The synthetic contact overview took 0.009 ms for 10, 0.034 ms for 100, 0.181 ms for 500 and 0.317 ms for 1,000 contacts at the median of 30 samples. The synthetic changed-record persistence proxy is in-memory serialization, with a 0.082 ms median at 100 contacts. This excludes device-protected storage latency. [Batch workload data](evidence/a4dff8e1/batch-bench.json)

## Scope and judging

The original feature is persistent recipient continuity with an explicit migration decision and native proposal enforcement. ZNS supplies public name records. The ZNS SDK already offers local cache lookup, Nym supplies network transport and upstream Zingo supplies wallet and payment primitives. The 100-contractor fixture classified 97 unchanged recipients and three cases requiring attention with zero additional registry requests. Independent key pinning, recovery friction and real operator adoption remain open. [Public competitor evidence](sprint-competitive-review.md) · [Upstream contribution plan](upstream-proposal.md)

Estimated **90/100** under the published rubric. Functionality 27/30, Zcash 25/25, usefulness and creativity 16/20, privacy and security 13.5/15, code and documentation 8.5/10. These use half-point scores in the five categories and are a self-assessment.

| Deduction | Reason and impact |
| --- | --- |
| Functionality −3 | A single stock-runtime macOS package was exercised. Platform coverage and frictionless distribution remain incomplete. |
| Usefulness −4 | The recurring contractor case exercises actual classification with fixtures. Independent onboarding and key replacement still take work. |
| Privacy and security −1.5 | Snapshot cadence and resolver metadata remain. The initial address and signing key require independent trust. |
| Code and documentation −1.5 | The local clean build is reproducible with the documented platform tools. The sprint's hosted graphical workflow and second-machine build remain unverified. |

A later release can tighten installation and external reproduction. Keep the current competition submission focused on the verified desktop receipt, the controlled migration journey and the public browser verifier. [Official judging criteria](https://buildz.cash/#rules)
