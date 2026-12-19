# Zingo Private Contacts

Zcash Build Weekend Kazakhstan · Identity, Access & Communication · Integrating Zcash Names into Zingo

## 1. Team

Ilyas · project owner and submitter. Confirm the registered spelling for the submission. Codex contributed implementation, tests and documentation.

## 2. Project description

A name can point to B after you have independently checked address A. Send and Quick Send remember the last address you checked. When the registry changes, Zingo stops the payment, shows both full addresses and waits for an independent check of the new destination. A fresh review binds the wallet, network, address, amount, memo and fee. An older review cannot authorize the changed payment.

## 3. Zcash integration

The wallet retrieves a shared testnet snapshot over Nym while the payment transport stays enabled. Searches and contact rechecks use the local snapshot. Turning Nym off stops live name lookup. Bootstrap errors and timeouts also stop lookup, with no direct fallback. The original explicit-address send policy remains under the wallet's existing controls.

Zcash Names SDK 0.19.0 already has local lookup and a snapshot scheduler. Zingo here retains its upstream SDK lock and uses a narrow client for the published `list_names` RPC so the wallet controls the transport, deadlines, completeness and lifecycle. The contribution is the combination of Nym snapshot delivery, separately saved address verification and the exact native proposal check. See the [technical report](docs/private-contacts.md) and the [upstream wallet documentation](docs/upstream-zingo-pc.md).

## 4. Install the submitted checkout

Use the source ZIP or clone the submitted repository at the submitted full commit. From that checkout, use Node 22.12+, Yarn Classic, stable Rust, and CMake.

```sh
yarn setup
yarn neon
```

The ZIP contains the same tracked sources as the local commit. It excludes installed dependencies, binaries, and wallet data.

## 5. Run the walkthrough

This fixture uses a fresh testnet wallet, synthetic contacts, fixed demo fee, and a dry-run executor. It works without changing the wallet's Nym setting. The actual resolver request shape can be observed on the local fixture server.

**Terminal 1**

```sh
demo_dir="$(node scripts/private-contacts/demo.js prepare)"
printf '%s\n' "$demo_dir"
node scripts/private-contacts/demo.js resolver "$demo_dir"
```

**Terminal 2** · replace `<demo-dir>` with the printed path.

```sh
ZINGO_PRIVATE_CONTACTS_DEMO_DIR='<demo-dir>' ZINGO_PRIVATE_CONTACTS_FIXTURE=1 yarn start:prod
```

1. Open Send. Pick Alice, enter `0.0025` TAZ, and review. Separately verify A with the first value from `node scripts/private-contacts/demo.js reference`.
2. Open a new review and leave it on screen. Run `printf 'B\n' > '<demo-dir>/registry-state'` in a third terminal. Wait for the scheduled refresh, then confirm. The old review is rejected.
3. Open a new review. Compare the two full addresses and verify the second value from the independent reference command. Review again and confirm. The wallet shows **Demo payment checked**.
4. Set `registry-state` to `offline` to reproduce a resolver failure at the next scheduled update.

For a live lookup inside the wallet, launch the isolated profile without the fixture flag and leave Nym enabled. The separate `--nym` command below reads the real testnet snapshot and reports only aggregate results.

## 6. Reproduce the checks

```sh
yarn private-contacts:verify
node scripts/private-contacts-live.js --nym
cargo test --locked --release --manifest-path native/Cargo.toml funded_private_contact_proposal_matches_exact_payment_and_never_broadcasts
node scripts/private-contacts/benchmark.js
```

For the optional Playwright run, stop the two-terminal fixture first. The script builds its own isolated profile and starts its own local servers. It uses the production bundle that you build in the first command.

```sh
yarn script:build
test_tools="$(mktemp -d)"
npm install --prefix "$test_tools" --no-save playwright@1.45.3
NODE_PATH="$test_tools/node_modules" node scripts/private-contacts/ui-test.js
```

Append `--live-registry` to the Playwright command to check the live Nym snapshot inside Electron and confirm that disabling Nym disables name lookup.

- [Live Nym read](docs/private-contacts-nym.json) and [local request trace](docs/private-contacts-tests.tap)
- [Test evidence and limitations](docs/private-contacts.md) and [synthetic benchmark samples](docs/private-contacts-benchmark.json)
- [Recording script and submission draft](docs/private-contacts-demo.md)

## 7. Limits and attribution

Live named payments are available on Zcash testnet. The client verifies registry shape, count and address network. The resolver does not supply a pinned read revision. Multipage snapshots use a reverse-order second pass and require matching records before local publication. This detects observed inconsistency and cannot prove what changed between reads. The adapter accepts up to 10,000 rows, 2 MiB per page and 8 MiB across both passes. Incremental synchronization and registration history remain outside this implementation.

The address-match claim is about a saved address. It cannot establish identity, control of the destination or an unobserved A → B → A change. The independent address channel remains the user's responsibility. The testnet fixture, Playwright run and local regtest proposal have no transaction broadcast.

Upstream code belongs to Zingo Labs and its contributors under the [repository license](LICENSE). The underlying resolver and SDK belong to the Zcash Names project. Prior work includes Zingo's existing Send flow, address book, Nym transport and Zingolib proposal construction.
