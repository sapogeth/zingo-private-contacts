# Mainnet readiness

Zingo Private Contacts can read the documented Mainnet ZNS deployment over Nym and validate its complete reported listing as Mainnet addresses. Private Contacts on Mainnet is opt-in. Mainnet named-payment proposals can be previewed by the wallet when it can fund them, and Mainnet named broadcasting is disabled in the renderer and Electron main. Ordinary explicit-address Zingo payments still use the upstream path. [Measured live reads](mainnet-evidence.md)

## Capability matrix

| Capability | Testnet | Mainnet with opt-in |
| --- | --- | --- |
| Read complete paginated registry over Nym | Live verified | Live verified |
| Search the accepted snapshot locally | Live verified | Live verified |
| Independently verify a destination | Wallet and synthetic evidence | Network-aware address validation and isolated implementation; see evidence |
| Monitor contacts and retain an observed interruption | Regression tested, including restart and restoration | Same state machine with separate network bucket; offline isolation test |
| Verify and accept an experimental Bonsai contact update | Native and Electron evidence | Native signed Mainnet fixture and network policy test |
| Enforce a shielded-only preference | Electron and funded mock-regtest | Same wallet rules and native output-pool check; funded Mainnet test not run |
| Prepare a native named proposal for review | Shared production adapter; exact outputs tested with funded mock-regtest | Preview path enabled; funded Mainnet proposal not run |
| Execute a named payment | Confirmed public Testnet receipt via the named-payment guard and native addon. Owner-operated Electron broadcast is a separate step. [Payment evidence](testnet-payment-evidence.md) | Disabled |
| Regtest named registry | Disabled | — |

A funded Mainnet proposal still needs independent validation in an isolated opt-in profile. Production spending would also require maintainer review of chain switching, device authorization, multi-output cases, stale proposals and protected storage on supported platforms.

## Enable locally

Start from a disposable profile and enable the existing Nym transport in Zingo. The flag is read when Electron starts.

```sh
ZINGO_PRIVATE_CONTACTS_MAINNET=1 yarn start:prod
yarn --silent private-contacts:mainnet-check --warm --json
yarn --silent private-contacts:mainnet-check --testnet --warm --json
```

The CLI uses the release addon and requires no wallet to be loaded. Exit 0 means the live checks passed, 1 means the check rejected a response or failed an assertion, and 2 means an external dependency or local prerequisite blocked it. The CLI prints aggregate records, durations, transport and validation state. A successful HTTP response over Nym means that connection worked for the observed retrieval.

## API and network boundaries

The ZcashMe indexer documentation lists `light.zcash.me/zns-mainnet-test` as the Mainnet read deployment and illustrates positional `resolve ["", limit, offset]`. The deployed service also answered the resolver's typed `list_names {limit, offset}` with `items, total, limit, offset`; the app uses that typed envelope on both networks. The observed `status` shape belongs to the resolver deployment and differs from the indexer README example. The measurement makes no assumption about registry guarantees based on the path name. Endpoint aliases are diagnostic evidence only and never serve as app fallback. [Indexer](https://github.com/zcashme/ZNS#try-it) · [Resolver and SDK](https://github.com/zcashme/zns-resolver)

The native wallet returns its consensus chain after opening. Electron binds that result to one active wallet and one registry, then starts only the selected network's scheduler. Switching wallets, switching networks or turning Nym off retires the active snapshot and pending reviews. Protected settings use separate network and wallet keys and preserve the existing Testnet names. Verification timestamps are wallet-local and recorded on a fresh independent check or approved signed change. A registry expiry or stale snapshot blocks named review even when an existing verification is on disk.

The wallet verifies exact page sizes and totals and rechecks multipage results in reverse order within bounded row, body and time limits. All destinations must pass the native chain decoder. The registry reports its own total and chain view. See [limitations](limitations.md) for scope.
