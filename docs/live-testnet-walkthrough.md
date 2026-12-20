# Live Testnet payment walkthrough

The recorded Testnet payment to the dedicated name was reviewed through Zingo’s payment guard and native addon, broadcast with owner authorization through a local Node harness, and confirmed in both wallets. This walkthrough gives the equivalent owner-operated desktop journey for a new disposable wallet. [Recorded payment](testnet-payment-evidence.md)

Use a disposable wallet and a cooperating recipient who controls a public **Testnet** Zcash Name. Ask the recipient to confirm their current full destination over a channel you already trust. Select a shielded-capable destination for a memo and obtain Testnet TAZ through a supported faucet or from a participating Testnet wallet. Keep the destination, payment amount and memo entirely within this intentionally public demonstration.

## Open the isolated wallet in preview mode

From the source tree after [setup](judge-guide.md), close any other Zingo PC window so its single-instance lock cannot intercept the launch. In one terminal, run:

```sh
rehearsal="$(node scripts/private-contacts/demo.js prepare-live-payment)"
ZINGO_PRIVATE_CONTACTS_DEMO_DIR="$rehearsal" ZINGO_PRIVATE_CONTACTS_FIXTURE=0 \
  ZINGO_PRIVATE_CONTACTS_AUTHORIZE_TAZ=0 yarn start:prod
```

The command generates a new Testnet wallet in a disposable directory. It prints the directory for reuse in the same terminal. Keep it private, especially once the wallet is funded. The existing demo fixture is separate. The payment rehearsal uses live Nym JSON-RPC rather than a loopback resolver.

1. Check **Isolated TAZ rehearsal**, **Testnet · TAZ** and the Nym indicator. Click **Receive**, transfer only TAZ into this wallet and wait for it to show spendable funds.
2. Open **Send** and type the agreed Testnet name. Select the result, enter a small amount and an optional agreed demo memo. Click **Review & send** to open the contact verification or proposal.
3. For an unverified contact, click **Verify address separately**, paste the recipient's independently obtained full address and save. Reopen the review. The verified contact indicator confirms the local binding. In Contact Sentinel the optional **Require shielded payment** policy protects the actual selected output.
4. Inspect the recipient, full destination (click the abbreviated address to expand and copy), amount, full memo, fee and **Selected output pools in proposal order**. Each output pool is supplied by the native proposal. The general privacy badge remains an estimate. Cancel after recording the review if the goal is a rehearsal.

## Optional real Testnet transaction

Only the wallet owner should relaunch the same disposable profile with named Testnet authorization enabled. Keep the terminal and `rehearsal` variable from the first launch.

```sh
ZINGO_PRIVATE_CONTACTS_DEMO_DIR="$rehearsal" ZINGO_PRIVATE_CONTACTS_FIXTURE=0 \
  ZINGO_PRIVATE_CONTACTS_AUTHORIZE_TAZ=1 yarn start:prod
```

Recreate and review the payment. If every field is expected, press **Confirm & send** and explicitly authorize the **TAZ** payment in the native confirmation. Wait for the result, then open **History** and verify the confirmation state. Record a transaction ID only if the recipient and sender consent to publishing that demo transaction. The isolated launch keeps normal explicit-address broadcasting disabled. Mainnet cannot be opened in this rehearsal.

[Current payment evidence and scope](testnet-payment-evidence.md) · [Recorded live registry evidence](mainnet-evidence.md)
