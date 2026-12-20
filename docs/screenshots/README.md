# Actual Zingo PC screenshots

Captured with the production renderer in Electron on an isolated profile. WebP copies retain the actual wallet screens. Live registry views use aggregate or empty contact state. Other images use synthetic Testnet contacts. A synthetic payment review is a UI fixture; funded native proposal evidence is separate.

| Screen | Capture and caption |
| --- | --- |
| Verified contact | [Pinned fingerprint and verified address](verified-recipient.webp) |
| Changed address | [Old and new destinations in the paused review](changed-destination.webp) |
| Authentic update | [Verified signature before independent approval](signed-update.webp) |
| Privacy rule | [Signature verified and shielded-only preference blocks the import](privacy-policy-blocked.webp) |
| Privacy warning | [Valid update after the test explicitly changes the preference](privacy-review.webp) |
| Payment review | [Synthetic review after accepting the updated destination](synthetic-payment-review.webp) |
| Contact Sentinel | [97 matches and three warnings in the 100-contact fixture](contractor-sentinel.webp) |
| Mainnet | [Mainnet Contact Sentinel on a disposable profile](mainnet-sentinel.webp) |
| Testnet | [Separate Testnet Contact Sentinel in the review-only rehearsal](testnet-sentinel.webp) |

To reproduce, build the renderer and run `scripts/private-contacts/ui-test.js` with Playwright and `ZINGO_PRIVATE_CONTACTS_CAPTURE_DIR` pointed at a temporary directory. Use the options `--signed-updates`, `--privacy-downgrade`, `--sentinel`, `--live-mainnet` and `--live-payment-preview`. The Mainnet integration test also switches to the Testnet wallet and checks that the previous snapshot is inaccessible.

## Contact continuity release

- [Observed contact history](observed-contact-history.webp) shows the B and A observations after the registered name points back to the saved address. This is the actual Zingo PC Address Book using synthetic Testnet contacts.
- [Funded Testnet review](funded-testnet-review.webp) shows a production Electron confirmation screen reviewing a real Testnet name before any send. The native fee is visible, and preview mode disables broadcast. [Execution path and clean repeat](../testnet-payment-evidence.md#separate-funded-electron-preview)

## Build Weekend captures

- [Signed change](signed-2f8150ba.webp) and [privacy pause](blocked-2f8150ba.webp) are genuine Electron dialogs with synthetic contacts.
- [Funded Testnet review](funded-adecd142.webp) uses the dedicated public demo contact. No broadcast.
- [Desktop](site-desktop.webp) and [mobile viewport](site-mobile.webp) show the Chromium demo. The simulated wallet and the separate WASM signature verifier have different scopes.
