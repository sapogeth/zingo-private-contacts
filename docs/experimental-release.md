# Zingo Private Contacts — Build Weekend Edition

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

A local artifact is for developer verification. Judges can use the dependency-free browser demo and source verification when a signed and notarized download is unavailable. Windows and Linux retain the upstream packaging definitions. Cross-platform installers were not validated in this release pass.
