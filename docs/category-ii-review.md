# Category II · Judge review

## What the project contributes

**Private contact discovery.** The wallet fetches a shared Zcash Names snapshot through Nym and resolves individual names locally. The lookup does not send the searched name to the registry. The registry still sees shared request metadata, and snapshots cannot reveal changes that occur between successful reads. [Recorded network evidence](mainnet-evidence.md)

**Recipient trust continuity.** Zingo stores the address the sender verified independently. A changed destination invalidates the old Send or Quick Send review. A signed update must match the pinned key, expected name and network, address pair, time window and sequence. Zingo still checks the shielded-only policy and requires explicit approval and a fresh native proposal. [Trust model](trust-model.md) · [Desktop evidence](testnet-payment-evidence.md#desktop-send-payment-on-20-december)

**Experimental post-quantum trust.** A long-lived contact key can protect future address updates. The same experimental Bonsai library also checks a separate, scoped grant in an independent localhost application. Its signed context covers the application, audience, resource, action, expiry and sequence. These are practical authentication and access-control examples in the track's private directory and recipient-verification scope. [Official Category II track](https://buildz.cash/category/identity-access-communication) · [Trust package](../packages/zcash-trust/README.md)

The Zcash Foundation reported NU8's activation with opt-in transparent Bonsai outputs. ZIP 274 describes the signature scheme. Private Contacts uses Bonsai experimentally for application-layer statements, with independent pinned keys. Its scope excludes consensus changes and post-quantum protection for shielded payments or the wallet as a whole. [Foundation activation report](https://zfnd.org/nu8-is-live-post-quantum-signatures-arrive-on-zcash-mainnet) · [ZIP 274](https://zips.z.cash/zip-0274)

## Scorecard

| Official criterion | Evidence available to judges | Remaining deduction |
| --- | --- | --- |
| Functionality · 30% | [Browser walkthrough](../demo/index.html), [desktop reproduction](judge-guide.md), actual Send and Quick Send review captures | Public desktop installation and platform coverage |
| Use of Zcash · 25% | Native proposal enforced an Ironwood output on the [confirmed Testnet payment](testnet-payment-evidence.md). ZNS and Nym support recipient discovery. | Mainnet named payments are preview-only |
| Usefulness and Creativity · 20% | Recipient history and stale-review rejection protect a repeat payment. The [independent access example](../packages/zcash-trust/examples/read-workspace.js) gates a real synthetic resource read. | The representative contractor and device scenarios use fixtures |
| Privacy and Security · 15% | Local lookup, protected contact state, pinned key, shielded-only refusal, distinct signed contexts and persistent replay checks | Initial trust still requires a separate channel. Registry timing and snapshot gaps remain |
| Code Quality and Documentation · 10% | [Locked setup and test commands](judge-guide.md), isolated package and [evidence index](evidence-index.md) | Experimental verifier and replay integration need independent review before production |

[Official judging criteria and weights](https://buildz.cash/#rules)

## Reproduce the key claims

Open the [public demo](https://sapogeth.github.io/zingo-private-contacts/). Walk through Alice's change, compare valid and modified Bonsai files, then try the scoped access page. Browser wallet screens are simulations. Signature verification executes locally. The browser replay state is tab-local.

From the repository root:

```sh
yarn setup
yarn private-contacts:test:node
yarn private-contacts:judge --evidence
npm ci --ignore-scripts --prefix packages/zcash-trust
npm test --prefix packages/zcash-trust
node packages/zcash-trust/examples/read-workspace.js
```

The standalone run should allow one protected read, deny seven concurrent repeats and deny another repeat after reopening the replay database. The separate recorded desktop payment preserves its original source revision. See the [judge guide](judge-guide.md) for native compilation and isolated Electron rehearsal.
