# Zingo Private Contacts — Build Weekend Edition

The earlier adecd142 ZIP remains **BLOCKED for distribution**. On macOS arm64 the extracted candidate passed static signature checks but failed to launch. Library validation rejected the Electron Framework because the team IDs differed. Do not distribute that ZIP or disable platform protections. Use the browser demo or source rehearsal. Distribution needs consistent signing, notarization and a fresh launch test.

## Verified unpacked Apple Silicon demo

The separate experimental demo uses a stock Electron 45.6.1 distribution and a production renderer and native addon built from `a4dff8e1ee8e00d741a6ccf47b8f668c4f33222c`. On macOS arm64, a fresh extraction launched with a new profile, checked the real native Bonsai update, rejected the stale review and opened a fresh review. The explicit native broadcast command refused the fixture profile. The ZIP is suitable for a local rehearsal. It lacks a Developer ID and notarization. Availability from a GitHub release requires a separate authorized publication.

Extract `Zingo-Private-Contacts-Demo-arm64.zip` and run `./Start\ demo.command` from Terminal in the extracted folder. The launcher prints the disposable signed examples and offers loopback registry stage controls. The package cannot send live Testnet or Mainnet transactions. Use the [source walkthrough](live-testnet-walkthrough.md) for a live Testnet review. If macOS blocks the local launch, use the [source rehearsal](judge-guide.md#desktop-rehearsal).

To reproduce, run `yarn setup`, `yarn neon`, `cargo build --locked --release --manifest-path native/Cargo.toml --example contact_key`, and `yarn script:build` from a clean Apple Silicon checkout with the placeholder SwapKit credential. Run `node scripts/private-contacts/package-unpacked-macos.js /path/to/electron-v45.6.1-darwin-arm64.zip /path/to/new-output`. The packager checks the stock Electron archive digest against the locked npm package. The output includes a build manifest with file hashes. Zip it with `ditto -c -k --keepParent` and run the source test `node scripts/private-contacts/portable-demo-smoke.js /path/to/freshly-extracted-demo` with Playwright on `NODE_PATH`.

## Release notes

- Wallet refusals now lead with the policy decision, with separate expired and missing-key messages in five languages.
- The browser separates the supplied key from wallet trust and reports local verification timing. Desktop and verifier build checks have separate diagnostic modes.
- For a local macOS arm64 automation rehearsal only, use a clean placeholder-only production build, a trusted compatible packaged ASAR and the test tools in the judge guide. Run `bash scripts/private-contacts/prepare-rehearsal.sh "/path/to/Zingo Private Contacts.app" /tmp/NewRehearsal` then `/tmp/NewRehearsal/Rehearse.command`. The folder uses stock Electron and bundled Node, extracted runtime dependencies and the current build. Keep it local. This is a test harness with simulated payments.

- Named reviews display the native proposal's selected output pools and require a new review if the recreated proposal selects different pools or changes the fee.
- An isolated Testnet rehearsal uses the live registry and starts in review-only mode. Mainnet named execution remains disabled.
- A valid Bonsai signature and a shielded-only policy rejection appear together. The browser demo presents eight scenarios and the 100-contractor queue.

## Package for Apple Silicon

Experimental Apple Silicon packaging uses the existing native and Electron production build. Run the packager only from an isolated source checkout with no generated swap credential. It refuses an existing output directory with files and builds a ZIP without publishing. Use your own reviewed signing and notarization process for distribution.

```sh
yarn setup
yarn neon
output="$(mktemp -d)"
node scripts/private-contacts/package-macos.js "$output"
git rev-parse HEAD
find "$output" -maxdepth 1 -name '*.zip' -exec shasum -a 256 {} \;
```

The app contains the experiment and its upstream Zingo PC base, affiliated package licenses and existing wallet security configuration. It does not package any prepared wallet or private keys. Mainnet named execution remains disabled. For the controlled Testnet walkthrough, use the documented source launch and dedicated disposable profile. [Safe rehearsal](live-testnet-walkthrough.md)

## Historical package

The earlier Apple Silicon ZIP built from **3aecf1fd064a62a1a95316807e26caa0edb14592**. ZIP integrity, executable architecture, addon architecture, bundle signature and packaged file listing were checked. The bundle has an ad-hoc signature, no Developer ID and no notarization. It has no published release URL. Judges can use the dependency-free browser demo and source verification. Windows and Linux retain the upstream packaging definitions. Cross-platform installers were outside this release run.

The local ZIP SHA-256 is `e0b83bfa4d671e6273049d98de7ac4cc0607458a99bf38416aead59bbdb26e3a`. The archive was created before the separate evidence commit.

## Build Weekend candidate

Desktop code and test runner source — `adecd1427ee94abfe5f1ec4e86c53f8b80a523a7`. The local Zingo-Private-Contacts-adecd142-arm64.zip SHA-256 is `18ebea18a1d57387ef1c35eed647ef94507358e1e7db88b13d05ba5caabe6504`. The package was built from an extracted e3f59a7e archive updated with the exact tracked delta through adecd142. Dependencies and the native release addon are unchanged across that delta. The ZIP passed decompression, deep strict codesign verification and an arm64 check for both the program and addon. The packaged ASAR listing was checked for wallet data and secret file types. Swap execution uses a placeholder credential. No Developer ID or notarization. This experimental binary has not been tested on another Mac. Respect Gatekeeper and use the source or browser path if blocked. Only macOS arm64 was packaged.

For source distribution, run `git archive --format=zip -o ../zingo-private-contacts-source.zip HEAD`, record `git rev-parse HEAD` and `shasum -a 256 ../zingo-private-contacts-source.zip`. Include [the MIT license](../LICENSE), upstream Zingo PC attribution and dependency notices. Follow the [judge setup](judge-guide.md) and [isolated demo](hackathon-demo.md). Publish the archive and hashes only after owner review.

Suggested GitHub About text — Private Zcash Name monitoring and experimental Bonsai signed contact updates inside Zingo PC.

Suggested topics — zcash, zingo, zcash-names, privacy, post-quantum, bonsai, rust, electron, nym, wallet.
