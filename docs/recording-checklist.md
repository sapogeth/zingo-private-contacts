# Recording checklist

- Select the dedicated fixture profile. Close personal wallet instances and unrelated applications. Use a consistent display scale and enable Do Not Disturb.
- Follow [wallet demo setup](hackathon-demo.md#wallet-recording-setup). Preload the explorer and [confirmed Testnet evidence](testnet-payment-evidence.md). Reuse the documented payment in the recording.
- Stage the signed and privacy fixtures separately. Open [the static demo](../README.md#5-running-the-project) and preload its contractor queue.
- Preload [clean-revision aggregate JSON](evidence-index.md), the offline PASS report, and [performance](performance.md).
- Verify the cursor and captions don't cover destinations or warnings. Read narration at a conversational pace. Keep the result under three minutes.
- Before sharing, scrub any secret material, wallet directory, unrelated history, personal contacts and any transaction ID whose publication wasn't agreed.
- Record or export the real wallet and test results before selecting a final Telegram video URL. [Submission checklist](submission-checklist.md)

For a rehearsal after building the production renderer and native example, set NODE_PATH to the optional Playwright 1.45.3 installation. Run `ZINGO_PRIVATE_CONTACTS_CAPTURE_DIR="$(mktemp -d)" yarn private-contacts:demo`. Each stage creates a disposable profile and loopback registry. The Send and Quick Send fixtures should invalidate the stale review and finish with a fresh review. Use the separately recorded funded preview for native fee and pool evidence.

If the profile is stale, close the rehearsal and start a fresh disposable run. If Nym is offline, label the recorded JSON with its source revision. If a fixture fails, stop recording, retain the error locally and rerun after checking the doctor and build. Never use personal data or weaken the shielded policy to finish a take.
