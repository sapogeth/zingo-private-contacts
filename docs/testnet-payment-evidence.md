# Confirmed Testnet payment

**zpccontinuityba1b66.zec received 0.0025 TAZ on public Zcash Testnet.** Both isolated wallets recorded the same TXID. The transaction was mined at block **4,765,346** and the recipient wallet observed **three confirmations**. [Testnet explorer](https://testnet.zcashexplorer.app/transactions/26be220ae80f3a4a38caf699c069d5f179d36c92ec8a70e109b8d9d5604949ac) · [Evidence JSON](../demo/data/testnet-payment-c898815.json)

| Stage | Observed evidence |
| --- | --- |
| Name registration | Separate one-year ZNS registration bound the demo name to the dedicated Testnet recipient. Registration payment was mined at block 4,765,298. ZNS published the registry record at 4,765,300. |
| Independent destination check | The full address derived from the recipient wallet matched the public ZNS record and the local lookup from Zingo’s native Nym snapshot. |
| Funded named review | Zingo’s payment guard and native proposal matched the verified destination, 250,000 zatoshis, an empty memo, Ironwood output and a fee of 2,000 zatoshis. |
| Authorization and send | The owner explicitly delegated this Testnet payment in chat. Execution used the application’s named-payment guard and native wallet from a local Node harness. |
| Confirmation | Sender and recipient records agreed on the TXID, and the separate recipient recorded 250,000 zatoshis received. |

The explorer can establish transaction inclusion and block height. The recorded destination, amount and memo are wallet-local checks of a shielded transaction. The 0.027 TAZ treasury registration payment and the 0.0025 TAZ payment to the registered name have distinct transaction IDs.

The live run used clean source commit `c8988153c693b57ceab95c3b33da1615e5b00024`, Zingo PC 3.1.1 and the pinned native addon. The [desktop walkthrough](live-testnet-walkthrough.md) describes owner-operated review and authorization. A desktop Send click and live History screenshot were unavailable for this run. The [wallet screenshot set](screenshots/README.md) labels its separate fixture review.

Run `yarn private-contacts:judge` for the funded mock-regtest regression without network spending. [Evidence index](evidence-index.md)
