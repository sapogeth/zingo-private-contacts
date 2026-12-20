# Zingo Private Contacts — Build Weekend Edition

## Release notes

- Named reviews display the native proposal's selected output pools and require a new review if the recreated proposal selects different pools or changes the fee.
- An isolated Testnet rehearsal uses the live registry and starts in review-only mode. Mainnet named execution remains disabled.
- A valid Bonsai signature and a shielded-only policy rejection appear together. The browser demo presents seven scenarios and the 100-contractor queue.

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

The local Apple Silicon ZIP built from **3aecf1fd064a62a1a95316807e26caa0edb14592**. ZIP integrity, executable architecture, addon architecture, bundle signature and packaged file listing were checked. The bundle has an ad-hoc signature, no Developer ID and no notarization. It has no published release URL. Judges can use the dependency-free browser demo and source verification. Windows and Linux retain the upstream packaging definitions. Cross-platform installers were outside this release run.

The local ZIP SHA-256 is `e0b83bfa4d671e6273049d98de7ac4cc0607458a99bf38416aead59bbdb26e3a`. The archive was created before the separate evidence commit.
