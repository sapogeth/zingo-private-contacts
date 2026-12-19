# Hackathon demo and submission kit

**One-sentence pitch.** Zingo Private Contacts watches verified Zcash recipients locally and lets them authorize address changes with an independently pinned Bonsai key.

**30-second pitch.** A recipient’s Zcash Name can quietly change destinations. Zingo reads one shared listing over Nym and checks your saved contacts on-device. Contact Sentinel remembers changes even when a name points back to its previous address. A recipient can sign a change with a dedicated Bonsai key you verified separately. The wallet checks the signature locally, warns when a payment could become transparent, and requires a fresh payment review.

**Technical description.** Electron main owns the bounded ZNS snapshot, encrypted user-scoped contact state and one-use proposal review. A separate native worker verifies imports with the published Bonsai implementation and a dedicated application context. The existing Zingolib proposal path checks exact ZIP-321 outputs and applies an optional shielded output requirement. The lab publishes raw synthetic measurements and distinguishes them from live testnet reads and local mock-regtest. [Technical format and trust model](bonsai-contact-updates.md)

## Wallet recording setup

Follow the [README installation](../README.md#install-from-a-clean-checkout), then prepare files and an isolated synthetic profile. Save the public key and fingerprint from the fixture command for the recording.

```sh
cargo build --locked --release --manifest-path native/Cargo.toml --example contact_key
fixture_dir="$(mktemp -d)/signed"
./native/target/release/examples/contact_key fixture "$fixture_dir"
demo_dir="$(node scripts/private-contacts/demo.js prepare-sentinel)"
printf 'Demo profile: %s\n' "$demo_dir"
node scripts/private-contacts/demo.js resolver "$demo_dir"
```

In a second terminal paste the printed demo path, then start the production renderer.

```sh
ZINGO_PRIVATE_CONTACTS_DEMO_DIR='<demo-dir>' ZINGO_PRIVATE_CONTACTS_FIXTURE=1 \
  ZINGO_PRIVATE_CONTACTS_RECORDING=1 yarn start:prod
```

Open Address Book, expand monitored contacts and pin the synthetic Alice key while A still matches. Open a Send review for `alice.zec` and keep the review on screen. From another terminal run `node scripts/private-contacts/demo.js stage '<demo-dir>' changed`, wait for it to be observed, then run the command with `restored` and wait again. Max is restored and Alice is still changed. Reject the old review and import `invalid.zcontact` followed by `valid.zcontact`. Accept the valid update and make a fresh review. Run the dry-run executor once. The terminal and in-wallet demo label identify the synthetic stage. Record the Address Book scenes in a separate take so the original confirmation stays open during the stale-review shot.

Open Privacy Lab with `node scripts/private-contacts/privacy-lab.js` and visit [Performance Lab](http://127.0.0.1:38862/performance). Serve the [standalone demo directory](../demo/index.html) and open it in a browser for the simulated walkthrough, or show the [actual wallet privacy warning](contact-privacy-downgrade.png) from the separate Orchard-to-transparent test. The HTML describes recorded native results and clearly labels simulated decisions.

## English recording script · 2:52

| Time | Show | Say |
| --- | --- | --- |
| 0:00–0:15 | Zingo Address Book | “Zcash destinations are evolving. When a recipient changes theirs, how can your wallet preserve trust without telling a resolver who you pay?” |
| 0:15–0:36 | Live Nym JSON and Privacy Lab request parameters | “The wallet downloads a shared testnet listing over Nym. The selected names stay local. Here you can see the resolver’s actual request parameters on the synthetic comparison.” |
| 0:36–0:56 | Change then restore the synthetic fixture | “Across 100 saved contacts, three need attention. Max’s previous address came back, but the wallet remembers that it saw a different address.” |
| 0:56–1:22 | Invalid and valid local imports for Alice | “Alice signs offline with her dedicated key. The sender can scan the public key QR and must confirm the fingerprint independently. An invalid signature fails. The valid file verifies against the pinned key.” |
| 1:22–1:42 | Wallet privacy warning and actual pool test | “A valid signature can authorize a less private destination. A shielded payment preference blocks transparent output. Native mock-regtest checks the pool selected by the proposal.” |
| 1:42–2:02 | Performance Lab chart and raw JSON | “These are recorded local timings. Three imports run three signature checks. Scheduled monitoring runs none.” |
| 2:02–2:28 | Stale review rejected, explicit acceptance and new review | “The old approval fails. Acceptance updates the protected contact record. I create a new review and run it once in the isolated simulation.” |
| 2:28–2:46 | Actual live read and funded mock-regtest evidence | “The real network evidence is a registry read. The funded proposal is mock-regtest. The wallet demo sent no transaction.” |
| 2:46–2:52 | Repository and reviewed commit | “Private name resolution. Persistent monitoring. Independently authenticated address updates.” |

## Telegram draft

> **Zingo Private Contacts** — Know when a Zcash recipient changes destinations without exposing who you monitor. Zingo reuses its shared Nym registry snapshot, remembers observed address changes across restarts, and verifies experimental Bonsai-signed updates with independently pinned contact keys. The demo separates live testnet reads, synthetic execution and funded mock-regtest.
>
> [Source and instructions](https://github.com/sapogeth/zingo-private-contacts)

## Submission and release checklist

- Check the submitted commit, native build, deterministic tests, GitHub Actions and archived raw measurements.
- Record and upload the demo to the [organizer’s Telegram topic](https://t.me/zcashkz/595). Use the link to the posted message.
- The current form has both a category and a challenge field and instructs teams to submit once. Choose **Category II — Identity, Access & Communication** and **Integrating Zcash Names into Zingo**, and include the public repository and exact commit. Check any later organizer clarification if it differs. [Submission form](https://buildz.cash/submit) · [Zingo challenge](https://buildz.cash/challenge/zingo)
- The deadline is December 20, 2026 at 23:59 Almaty time (UTC+5). [Organizer site](https://buildz.cash/) · [Participant guide](https://hackmd.io/@zec/zbwmd)

## Repository description and release notes

Private testnet Zcash Name monitoring in Zingo PC with persistent contact trust, experimental Bonsai-signed updates and privacy-aware reviews.

Suggested topics: `zcash`, `zingo`, `zns`, `nym`, `bonsai`, `electron`, `wallet`, `testnet`.

- Recipient public key QR export and sender import retain independent fingerprint confirmation.
- The organizational scenario exercises 100 contractors, native verification, and a sanitized aggregate report.
- The offline judge command, current SDK comparison, unique-address benchmarks, recovery checks and five wallet locales are documented.

For recording, preload the local browser demo, recipient public QR, signed and invalid fixture files, and Performance Lab. Keep the live output, synthetic wallet and mock-regtest results clearly labeled. Run the judge command and verify hosted checks on the precise SHA before sharing. Deploy only `demo/` if explicitly authorized.
