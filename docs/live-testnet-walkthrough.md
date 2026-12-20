# Live Testnet walkthrough

Use a disposable wallet created for this session. Select **Testnet · TAZ**, enable Nym, and keep this wallet separate from personal funds. Run the public registry read before using the wallet.

```sh
yarn --silent private-contacts:mainnet-check --testnet --warm --json
yarn script:build
yarn start:prod
```

1. In Send, enter a registered Testnet Zcash Name. Look for the Nym snapshot time and check the selected **Testnet · TAZ** wallet.
2. Obtain the current full Testnet address through an independent channel controlled by the recipient. Compare it with the destination shown by the wallet. Use **Verify address separately** to save the binding.
3. For a funded rehearsal, use only funds in the disposable Testnet wallet. Enter an agreed amount and an optional memo for a receiver that supports memos. Open the payment review. Verify the full destination, amount, memo, fee and indicated privacy. Enable **Require shielded payment** if a shielded output is necessary. The native proposal adapter verifies exact ZIP 321 outputs and enforces the selected output pool when required.
4. Cancel the review to complete the non-broadcast rehearsal. Use the separate synthetic signed-update and privacy-downgrade walkthrough to repeat a controlled legitimate change, rejected old review and shielded-only block. A controlled live change requires cooperation by the Testnet name holder.

A real TAZ payment is optional and requires an explicitly authorized, funded Testnet wallet and consent to the recipient, amount, memo, fee and privacy shown in the fresh review. The wallet's final authorization remains a manual action. A transaction ID or confirmation belongs in evidence only after it exists.

| Evidence collected | Scope |
| --- | --- |
| Shared ZNS Testnet read through Nym | 27 public registrations, native network validation; local lookup |
| Independent contact verification, signed migration, stale review and privacy downgrade | Disposable Electron fixture plus native Bonsai |
| Exact recipient, amount, memo, fee, output pool | Funded local mock-regtest; mempool remains empty |
| Funded proposal to a live named Testnet recipient; public transaction or confirmation | Pending a funded disposable fixture, independent recipient and user authorization |

[Recorded network results](mainnet-evidence.md) · [Wallet fixtures and offline judge command](judge-guide.md)
