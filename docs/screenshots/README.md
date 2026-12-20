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
