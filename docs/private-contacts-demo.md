# Recording and release kit

Prepare the live Nym output, the Privacy Lab browser tab and a fresh 100-contact recording profile using the [README commands](../README.md#reproduce-the-demo). Set the wallet to at least 1150 × 600. Show the synthetic label whenever recording fixture output. Open a `max.zec` payment review before changing the fixture and keep the independent reference in a separate terminal. Edit out the idle portion of each eight-second refresh and keep the two observed snapshots in order.

## Recording script · 2:48

| Time | Show | Say |
| --- | --- | --- |
| 00:00–00:15 | Address Book with 100 saved verifications. | “Imagine you’re responsible for paying 100 people in Zcash. Three of their registrations require attention. Can your wallet identify them without telling a server who you monitor?” |
| 00:15–00:34 | Successful `node scripts/private-contacts-live.js --nym` output. | “This read comes from the live Zcash testnet registry over Nym. Native Zcash code validates the addresses. All name searches use this shared data locally.” |
| 00:34–00:56 | Run Privacy Lab again. Point to the resolver’s recorded parameters on both sides. | “The original SDK sends Alice and Bob to the resolver. The shared path sends only pagination parameters. Two local lookups and 100 checks add zero resolver requests.” |
| 00:56–01:23 | Show the synthetic 100 of 100 state. Run `stage … changed`, wait for its snapshot, and show Alice, Bob and Max under attention. | “This synthetic profile starts with 100 matching addresses. Alice and Max now point to different destinations, and Bob’s registration has expired.” |
| 01:23–01:49 | Run `stage … restored`. Return to Address Book and highlight Max alongside 97 matches and three warnings. | “Max points back to the address we checked before. Sentinel remembers that it saw a different address. His payment remains blocked. A change between downloaded snapshots can escape observation.” |
| 01:49–02:17 | Reject the old confirmation. Review Max again, paste the separate reference, then start a fresh review and confirm once. | “The original approval has expired. Max needs a fresh independent address check and a new payment review. The isolated executor ran once. This was a dry-run.” |
| 02:17–02:38 | Show test evidence, the native mock-regtest result and benchmark. | “The wallet compares the real native proposal in funded mock-regtest. Our benchmark measures snapshot processing separately from contact checks. Shared snapshots trade bandwidth for name-independent requests.” |
| 02:38–02:48 | Show the repository and exact submitted commit SHA. | “Zingo Private Contacts. Know when your recipients change, without revealing who you monitor.” |

## Telegram draft

> **Zingo Private Contacts** — Know when your recipients change, without revealing who you monitor.
>
> Zingo resolves testnet Zcash Names locally from a shared registry snapshot over Nym. Contact Sentinel flags observed changes, even if a name points back to a previously checked address. The video shows the live Nym read, a synthetic 100-contact demo, and one isolated dry-run.
>
> Identity, Access & Communication · Integrating Zcash Names into Zingo
>
> [Source and reproduction](https://github.com/sapogeth/zingo-private-contacts)

## GitHub About

Private Zcash Name resolution over Nym, proactive recipient monitoring and independently verified payments in Zingo PC.

Suggested topics: `zcash`, `zcash-names`, `nym`, `wallet`, `electron`, `rust`, `privacy`, `hackathon`.

## Draft release notes

- Contact Sentinel checks saved verifications when a complete snapshot is accepted. Observed interruptions persist in protected wallet-local storage until the user independently verifies or removes the binding.
- Address Book prioritizes contacts that need attention. The Dashboard shows a compact summary. Both support English, Russian and discreet mode.
- Send and Quick Send block interrupted bindings through their shared one-use payment guard.
- The local Privacy Lab shows the request contents recorded by its loopback resolver.
- The isolated recording fixture demonstrates 100 contacts, three flags, an observed restoration and a single synthetic payment execution.

## Submission

- Review the final commit, push to the public default branch and check hosted CI on that exact SHA.
- Record the demo and post it in the [Telegram submission topic](https://t.me/zcashkz/595).
- Submit the repository, full SHA and Telegram message link under Identity, Access & Communication and Integrating Zcash Names into Zingo. The current form offers both fields and requests one submission per team. [Submission form](https://buildz.cash/submit)
- The organizer deadline is December 20, 2026, 23:59 Astana time (UTC+5). [Organizer site](https://buildz.cash/) · [Participant guide](https://hackmd.io/@zec/zbwmd)
