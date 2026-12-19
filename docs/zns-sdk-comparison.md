# ZNS SDK comparison

**The published ZNS SDK 0.19.0 already performs private local name lookup from a shared snapshot.** The production Zingo lockfile still selects 0.12.0. This experiment installs the newer SDK in a separate directory and does not alter that lockfile. Published source and npm metadata were inspected on December 20, 2026, Almaty time. [npm package 0.19.0](https://www.npmjs.com/package/zcashname-sdk/v/0.19.0) · [Resolver and TypeScript SDK source](https://github.com/zcashme/zns-resolver)

## Measured loopback workload

Three snapshots contain 100 synthetic, valid testnet destinations with active registrations. Each stage runs Alice, Bob, Max, Alice again and one absent name. The test asserts all results, including an address change and restoration. The pinned SDK and the wallet adapter advance manually through the fixture stages. The current SDK uses its real constructor fetch and two real 30-second scheduled refreshes, captured at about 0.10, 30.07 and 60.07 seconds. All clients use explicit loopback endpoints. The wallet adapter uses its production registry parser and the native decoder; native Nym transport is separate evidence.

| Path | All requests | Name-specific | Address-specific | Shared | Request bytes | Response bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Locked SDK 0.12.0 | 15 | 15 | 0 | 0 | 1,047 | 1,860 |
| Published SDK 0.19.0 | 3 | 0 | 0 | 3 | 165 | 35,448 |
| Zingo, zero monitored | 3 | 0 | 0 | 3 | 240 | 35,583 |
| Zingo, 100 monitored | 3 | 0 | 0 | 3 | 240 | 35,583 |

The repeated Alice search made another request in 0.12.0 and no request in 0.19.0 or Zingo. The latter two made zero search-triggered requests. The 0.19.0 shared read is `resolve` with empty parameters. Zingo uses `list_names` with bounded pagination and checks native address decoding and completeness before acceptance. The unpaginated SDK behavior was measured with 100 rows only. The separate positive controls show that explicitly calling `resolveNameOnServer` or `reverseLookup` exposes the requested name or address, respectively; these controls are excluded from the table. At 100 pinned verifications, Zingo reports 98 matches and two contacts requiring attention, including the restored address that remained flagged.

| Capability | SDK 0.12.0 | SDK 0.19.0 | Zingo Private Contacts |
| --- | --- | --- | --- |
| Cached private forward lookup in this workload | Per-name request | Shared snapshot and local search | Shared snapshot and local search |
| Built-in Nym transport | Published client uses HTTP fetch | Published client uses HTTP fetch | Native Nym path for live snapshots, no direct fallback |
| Persistence of independently verified contact state and observed restoration | Outside the inspected client API | Outside the inspected client API | Tested |
| Dedicated contact signatures, migration acceptance and shielded-only policy | Outside the inspected client API | Outside the inspected client API | Native and Electron evidence |
| One-use payment review and native proposal validation | Wallet operation outside the inspected client API | Wallet operation outside the inspected client API | Enforced in Zingo |

The published SDK accepts an explicit resolver URL. Routing it through a separately configured network bridge or custom runtime was not evaluated. This comparison attributes cache-based lookup to ZNS. The wallet contribution is Nym delivery, strict snapshot acceptance, persistent contact continuity, explicit signature-backed migration and enforcement through the payment lifecycle.

## Reproduce

```sh
sdk_dir="$(mktemp -d)"
npm install --prefix "$sdk_dir" --ignore-scripts --no-audit --no-fund zcashname-sdk@0.19.0
node scripts/private-contacts/sdk-comparison.js "$sdk_dir/node_modules/zcashname-sdk"
```

Requires the native addon from `yarn neon`. The comparison takes about one minute. [Actual request counts, body sizes and timer trace](zns-sdk-comparison-results.json)
