# 90-second judge recording

Use the actual isolated desktop rehearsal, the local trust demo, and the confirmed Testnet evidence. Keep the labels **Controlled wallet fixture**, **Local device fixture**, and **Confirmed Testnet payment** visible for their separate segments.

| Time | Screen action | English narration |
| --- | --- | --- |
| 0:00–0:10 | Open Send with Alice's verified name and show the original review. | “Alice's Zcash Name is familiar. Today the address behind it has changed. Would your wallet still let you use yesterday's approval?” |
| 0:10–0:25 | Change the controlled registry from A to B. Submit the prior review and hold on the warning. | “Zingo remembers the address I checked. It blocks the old review and shows both addresses so I can investigate.” |
| 0:25–0:40 | Import the signed update. Open the review and show the pinned key check. | “Zingo runs the native Bonsai verifier and checks the contact, network and saved address. I still have to decide whether to accept the move.” |
| 0:40–0:50 | Accept explicitly and open a fresh review. | “Acceptance changes the saved contact. A fresh native payment review is still required.” |
| 0:50–1:05 | Show the trust page and the localhost consumer’s successful protected read. | “The same local trust layer can check scoped access. The sample service releases its workspace record only after the grant passes.” |
| 1:05–1:15 | Show the rejected contact credential and repeated device request. | “A contact update cannot open this resource. The access service consumes the sequence once, and rejects a repeat even after reopening the database.” |
| 1:15–1:25 | Show the public explorer result and then the installed package in an empty consumer. | “This separate Testnet receipt records a confirmed desktop payment. The verifier package installs locally and runs independently of the wallet.” |
| 1:25–1:30 | Return to the homepage. | “A valid signature is not the same as wallet trust.” |

After setup, run `yarn private-contacts:demo` for the isolated wallet. Run `node packages/zcash-trust/examples/read-workspace.js` for the synthetic protected operation and open the [trust demo](../demo/trust.html). Keep local profile paths and unrelated windows off screen. Use the [confirmed Testnet receipt](testnet-payment-evidence.md#desktop-send-payment-on-20-december) as recorded. If recording fails, restart the disposable fixture. [Submission checklist](submission-checklist.md)
