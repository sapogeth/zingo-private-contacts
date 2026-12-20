# Privacy Observatory

The wallet schedules shared Zcash Names snapshots over Nym. Local names are matched against the accepted snapshot. The snapshot still has a destination, request timing and pagination visible to the resolver. Wallet synchronization has its own traffic. Transparent on-chain payment details are public, and the encrypted contact history lives on the local device.

The synthetic loopback experiment records resolver requests before and after two local searches, then refreshes twice. It deliberately uses fixture names. It does not run on personal wallets or send remote analytics.

```sh
node scripts/private-contacts/privacy-lab.js --json
```

Inspect `shared.requestsDuringLocalSearches`, `nameDependentRequests`, and `scheduledSnapshotRequests`. The first measures the request delta from the existing live fixture trace during just the two lookups. The byte counts cover response bodies across the experiment. Duration measures the combined loopback workload. [Current fixture trace](evidence/privacy-observatory-c810d843.json)

The independent live registry samples report Nym transport, snapshot counts, response bytes, native address validation and local lookup timings. Their timings include network work. The snapshot application benchmark measures processing separately. [Network run](mainnet-evidence.md) · [Performance](performance.md)
