# 90-second wallet demo

Use the [recording checklist](recording-checklist.md) and the [isolated rehearsal commands](judge-guide.md#desktop-rehearsal). Record the sandboxed Electron wallet using the disposable signed-update and privacy fixtures. Keep the caption **Controlled Testnet fixture · simulated payment** visible during those clips. Open the existing public transaction evidence separately. Use [the 2:45 script](final-video-script.md) if the review needs additional context.

| Time | Screen action | English narration |
| --- | --- | --- |
| 0:00–0:10 | Start on the actual changed-destination dialog. Point to the two addresses. | “You pay Alice through the same Zcash Name every month. Today it points to a different address. Would your wallet notice before you send?” |
| 0:10–0:25 | Rewind to the verified contact and initial Send review. Keep the disposable Testnet label visible. | “I independently checked Alice’s address. Zingo remembers it. The app resolves her name locally from a shared registry snapshot. Here is the payment review for the original address.” |
| 0:25–0:40 | Move the fixture from A to B, then submit the open review in the automated rehearsal. Hold on the rejection. | “The registry changes to address B. I submit the open review. The wallet rejects it and shows both addresses. The old approval cannot authorize the new destination.” |
| 0:40–0:55 | Show the independently checked fingerprint and import the signed update. Point to Review signed update. | “Alice shares a signed update. The native Bonsai verifier checks it against the contact key I enrolled independently. I can review the signed change and decide whether to accept it.” |
| 0:55–1:10 | Cut to the second fixture. Hold on the shielded-only rejection, then point to signature status. | “This second update also has a valid signature. It proposes a receiver my privacy rule excludes. Zingo blocks it. The signature cannot change my privacy setting.” |
| 1:10–1:20 | Return to the accepted update and fresh review. Cut to the documented public receipt with its date and source revision. | “After acceptance, Zingo builds a fresh review. This separate Testnet receipt shows a payment sent from the desktop wallet and confirmed in the recipient wallet.” |
| 1:20–1:30 | Open the public homepage and show Try and Verify. | “A valid signature is not the same as wallet trust. Try the address-change walkthrough or run the verifier on your device.” |

## Recording and recovery

```sh
capture="$(mktemp -d)"
ZINGO_PRIVATE_CONTACTS_CAPTURE_DIR="$capture" yarn private-contacts:demo
```

Expect three PASS records. Record in a new fixture profile if a review or signing key was already accepted. If Nym is unavailable, use the dated evidence and label it as recorded. If a new live transaction is unavailable, show the earlier explorer receipt and state its origin. Keep real wallet profiles, keys, memos outside the fixture, home-directory paths and notifications off screen. Verify the exported length and captions before using the [submission text](submission-text.md).
