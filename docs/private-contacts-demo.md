# Recording and release kit

## Setup before recording

Use a built checkout. Close other Zingo PC instances. Generate the synthetic profile only once so its saved verification survives between shots. Capture the fixed fixture requests in a terminal beside Electron.

```sh
yarn setup
yarn neon
node scripts/private-contacts-live.js --nym
node scripts/private-contacts/demo.js reference
demo_dir="$(node scripts/private-contacts/demo.js prepare)"
printf '%s\n' "$demo_dir"
node scripts/private-contacts/demo.js resolver "$demo_dir"
```

In another terminal, substitute the printed path. The eight-second refresh applies only to the explicit fixture recording mode.

```sh
ZINGO_PRIVATE_CONTACTS_DEMO_DIR='<demo-dir>' \
  ZINGO_PRIVATE_CONTACTS_FIXTURE=1 ZINGO_PRIVATE_CONTACTS_RECORDING=1 yarn start:prod
```

Keep a third terminal ready with these two state changes. Run only the state shown in the timeline.

```sh
printf 'B\n' > '<demo-dir>/registry-state'
printf 'offline\n' > '<demo-dir>/registry-state'
```

## Narration and visible results

| Time | Show | Say |
| --- | --- | --- |
| 00:00–00:15 | Alice in Send on the isolated testnet wallet. | “You paid Alice last month. Today her Zcash Name still works, but it points to a different address. Should your wallet trust it?” |
| 00:15–00:40 | Latest successful output from `node scripts/private-contacts-live.js --nym`. | “This is the public testnet registry over Nym. One shared response yields two distinct local results. The request contains paging fields and no selected name.” |
| 00:40–01:00 | Label the synthetic fixture, search Alice, Bob and an absent name, then select Alice. Show a scheduled POST in the fixture terminal. | “With this controlled fixture, you can see what the resolver receives. The same scheduled request has no chosen alias.” |
| 01:00–01:35 | Enter 0.0025 TAZ. Save independent A, open a new review, set the fixture to B and wait for its next update. Confirm the old review. | “Alice's listing moved while the review was open. The wallet rejects the old approval. The test executor has received zero payments.” |
| 01:35–02:00 | Open review again. Show both full addresses. Paste B from the separate reference terminal. Save, review and confirm again. | “The wallet compares the address supplied through a separate channel. The new approval reaches the test executor once. No funds were sent.” |
| 02:00–02:20 | Set the fixture to offline. After the next scheduled refresh, open Review. | “When the snapshot becomes unavailable, named payments pause.” |
| 02:20–02:40 | Show regtest output, the two UI runs, and the benchmark summary. | “The funded local regtest prepares and checks a real native proposal without signing or broadcast. Large snapshots cost more bandwidth and processing, so we show those measurements separately.” |
| 02:40–02:50 | Show the public repository and the exact submitted SHA. | “The name is the same. Check whether its address still matches your saved verification.” |

## Telegram description

> **Zingo Private Contacts** — The name is the same. The recipient has changed.
>
> Zingo resolves Zcash Names locally from a shared testnet snapshot fetched over Nym. When a recurring recipient's address changes, an old confirmation is rejected and the wallet asks for an independent address check. The video shows live testnet registry access, a clearly labeled synthetic change, and a dry-run payment. No funds were sent.
>
> Identity, Access & Communication · Integrating Zcash Names into Zingo
> Source and reproduction: https://github.com/sapogeth/zingo-private-contacts

## GitHub About

Private Zcash Name lookup over Nym, independently checked addresses, and native proposal validation in Zingo PC.

Suggested topics: `zcash`, `zcash-names`, `nym`, `wallet`, `electron`, `rust`, `privacy`, `hackathon`.

## Draft release notes

- Added verified address continuity and one-use reviews to Zingo Send and Quick Send.
- Fetches shared testnet listings over Nym, with bounded pagination and no direct fallback.
- Adds a recording fixture, two production Electron UI journeys, an offline mock-regtest proposal check and raw benchmark evidence.
- Supports named payments on testnet. Fixture execution is simulated. Registry data is trusted within the documented snapshot limits.

## Submission checklist

- Push the final reviewed commit to the public repository's default branch and confirm that CI passes on that exact tip.
- Record up to 2:50 and post the video to the [Telegram submission topic](https://t.me/zcashkz/595). Copy the link to the actual message.
- Add the public repository, full SHA and Telegram message to the [submission form](https://buildz.cash/submit). Select Identity, Access & Communication and Integrating Zcash Names into Zingo. The current form offers both fields and says to submit once per team. The older participant guide and FAQ say to submit twice. Follow the current form or a newer organizer instruction.
- Submit by December 20, 2026, at 23:59 Astana time (UTC+5). [Organizer rules](https://buildz.cash/) · [Participant guide](https://hackmd.io/@zec/zbwmd)
