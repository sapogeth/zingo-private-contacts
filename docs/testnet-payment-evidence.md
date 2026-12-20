# Confirmed Testnet payments

## Desktop Send payment on 20 December

Actual Electron Send broadcast one owner-authorized Testnet payment to `zpccontinuityba1b66.zec`. Send and Quick Send agreed on the independently verified destination, 0.0025 TAZ amount, 0.00002 TAZ fee, 0.00252 TAZ total, Ironwood output and exact demo memo. The wallet enforced its shielded-only policy and rechecked the native proposal before broadcast.

The sender observed transmission at 16:00:27 UTC and four confirmations in block 4,766,344 at 16:01:30 UTC. The separate recipient wallet verified the amount and memo with five confirmations at 16:02:01 UTC. ZecBlock independently reported the canonical block, fee and Ironwood bundle. [Explorer record](https://api.testnet.cipherscan.app/api/tx/2c8d57f18edc326e2e20986b5afcf05b522362c6bbc9be6aca8e31869983029c) · [Receipt JSON](evidence/a4dff8e1/payment-evidence.json) · [Send](evidence/a4dff8e1/funded-testnet-review.png) · [Quick Send review](evidence/a4dff8e1/funded-testnet-quick-review.png)

Source `a4dff8e1ee8e00d741a6ccf47b8f668c4f33222c`, macOS arm64, Electron 45.6.1 and the locked native addon from the clean build. Quick Send completed its review without transmitting a second payment. The signed A→B migration, stale review and privacy conflict use a separate controlled fixture. The funded mock-regtest proposal is an offline regression. [Evidence manifest](evidence/a4dff8e1/manifest.json)

## Earlier Testnet payment

**zpccontinuityba1b66.zec received 0.0025 TAZ on public Zcash Testnet.** Both isolated wallets recorded the same TXID. The transaction was mined at block **4,765,346** and the recipient wallet observed **three confirmations**. [Testnet explorer](https://testnet.zcashexplorer.app/transactions/26be220ae80f3a4a38caf699c069d5f179d36c92ec8a70e109b8d9d5604949ac) · [Evidence JSON](../demo/data/testnet-payment-c898815.json)

| Stage | Observed evidence |
| --- | --- |
| Name registration | Separate one-year ZNS registration bound the demo name to the dedicated Testnet recipient. Registration payment was mined at block 4,765,298. ZNS published the registry record at 4,765,300. |
| Independent destination check | The full address derived from the recipient wallet matched the public ZNS record and the local lookup from Zingo’s native Nym snapshot. |
| Funded named review | Zingo’s payment guard and native proposal matched the verified destination, 250,000 zatoshis, an empty memo, Ironwood output and a fee of 2,000 zatoshis. |
| Authorization and send | The owner explicitly delegated this Testnet payment in chat. Execution used the application’s named-payment guard and native wallet from a local Node harness. |
| Confirmation | Sender and recipient records agreed on the TXID, and the separate recipient recorded 250,000 zatoshis received. |

The explorer can establish transaction inclusion and block height. The recorded destination, amount and memo are wallet-local checks of a shielded transaction. The 0.027 TAZ treasury registration payment and the 0.0025 TAZ payment to the registered name have distinct transaction IDs.

The live run used clean source commit `c8988153c693b57ceab95c3b33da1615e5b00024`, Zingo PC 3.1.1 and the pinned native addon. The [desktop walkthrough](live-testnet-walkthrough.md) describes owner-operated review and authorization. This confirmed transaction has no recorded desktop Send click. [Separate funded Electron preview](#separate-funded-electron-preview)

Run `yarn private-contacts:judge` for the funded mock-regtest regression without network spending. [Evidence index](evidence-index.md)

## Separate funded Electron preview

The production Electron renderer independently verified the same Testnet name, opened the real review and matched the full destination, 0.0025 TAZ, memo, 0.00002 TAZ fee and Ironwood output against the native proposal. Send was disabled throughout. This review has its own demo memo and did not produce the historical TXID above.

**Clean repeats on adecd142.** Two separate copies of the dedicated funded profile reached the sampled tip with all reported blocks and outputs scanned, a three-confirmation requirement and sufficient confirmed shielded funds. The runner reserves an empty directory and copies exclusively before opening any wallet there. It checks progress while the continuous sync task is running. This avoids a potential late save from a placeholder wallet. The precise cause of each earlier failure was not independently proven. The test then checks the live name, address, fee, pool and disabled execution. [Capture](screenshots/funded-adecd142.webp) · [Machine results and earlier attempts](evidence/preview-adecd142.json) · [Reproduce](live-testnet-walkthrough.md)

An earlier successful preview used the clean renderer sources from `05e3d574` and a working tree with the updated test harness and documentation. A clean repeat on `c810d843` paused when its rescan did not report sufficient confirmed shielded funds. No new desktop broadcast or recipient-side receipt was attempted. [Screenshot](screenshots/funded-testnet-review.webp) · [Machine-readable evidence for both runs](evidence/funded-electron-c810d843.json)
