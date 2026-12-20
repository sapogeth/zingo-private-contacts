# Final English video script · 2:55

Use the existing Zingo capture or a fresh isolated Testnet window. Keep the network and fixture labels visible. Put the TXID card on screen when describing public confirmation.

| Time | Exact narration | Screen action and expected result | Source |
| --- | --- | --- | --- |
| 0:00–0:15 | “You paid Alice last month. Today, the very same Zcash Name points to a different address. Before you pay again, how do you know where your money is going?” | Start on the changed-address dialog. Point to the previous address, then the current one. | Electron fixture |
| 0:15–0:40 | “Zingo downloads a shared Zcash Names snapshot through Nym. It looks up the name on your device. Here is Alice’s saved address. I confirmed it through a channel I already trust, and Zingo remembers that decision.” | Open Sentinel and Verify details. Show the date and verification method, then the recorded live Nym sample. | Electron fixture and recorded live read |
| 0:40–1:05 | “The next snapshot shows a new address. The wallet keeps the verified address and shows the new one beside it. Even if the old address comes back, you can still see the interruption that Zingo observed.” | Stage B and then A in the fixture. Open Recent contact history. | Electron fixture |
| 1:05–1:25 | “An earlier payment review cannot be reused now. Zingo pauses the payment and tells me what to do next. I can ask Alice for the full address through a separate trusted channel, or inspect her signed update.” | Keep the stale review warning visible. Return to Send and show the two available next actions. | Electron fixture |
| 1:25–1:50 | “I already confirmed the fingerprint of Alice’s dedicated contact key. Zingo checks the update with the experimental Bonsai verifier. I review the new address and accept it. Payment approval is still a separate decision.” | Open the signed-file result, show the pinned key and accepted state, then open a fresh review. | Real verifier, synthetic contact |
| 1:50–2:10 | “The local resolver trace shows two searches and zero additional requests during those searches. Native verification and complete application staging are timed separately. You can download the raw samples and reproduce the checks.” | Show Privacy Observatory and the measured-performance panel. | Recorded synthetic trace and synthetic benchmark |
| 2:10–2:35 | “Here is a genuine Testnet payment review from Electron, with the selected shielded output pool and the native fee. A separate recorded Testnet payment delivered point zero zero two five TAZ. Both wallets agreed on the transaction ID, and the recipient observed three confirmations.” | Show the funded preview screenshot with its review-only label. Cut to the real TXID card and explorer block. | Live Electron preview and separate confirmed Testnet send |
| 2:35–2:50 | “Mainnet name lookup is opt-in, and named payments are preview-only. A company paying recurring contractors can use the same workflow to see which destinations need attention before paying.” | Show live registry evidence and three contractor exceptions. | Recorded live read and synthetic queue |
| 2:50–2:55 | “Keep paying the recipient you actually verified.” | Hold on project name, evidence links and the judge command. | Closing card |

[Recorded Testnet payment and Electron scope](testnet-payment-evidence.md) · [Evidence index](evidence-index.md)

If the network is unavailable, use the saved Electron captures, sanitized JSON and the recorded public transaction identifier. Label the date of the live read and keep the real transaction separate from the fixture review and the funded read-only preview.
