#!/bin/bash
# Assemble a local macOS fixture rehearsal from an existing experimental ASAR.
set -euo pipefail
[[ "$(uname -sm)" == "Darwin arm64" ]]
app=${1:?Pass the experimental .app directory}
target=${2:?Pass a new output directory}
mkdir "$target"
node_modules/.bin/asar extract "$app/Contents/Resources/app.asar" "$target"
grep -q replace-me-with-real-key src/swap/swapKitSecrets.ts
cp -R build/. "$target/build/"
cp src/native.node "$target/build/native.node"
mkdir -p "$target"/{scripts/private-contacts,src,native/target/release/examples}
cp LICENSE package.json "$target/"
cp -R public "$target/"
cp scripts/private-contacts/{ui-test,demo,fixtures,contact-key-qr}.js "$target/scripts/private-contacts/"
cp native/target/release/examples/contact_key "$target/native/target/release/examples/"
ln -s ../build/native.node "$target/src/native.node"
cp -R node_modules/electron "$target/node_modules/"
for pkg in playwright playwright-core; do
  cp -R "$(node -p "require('path').dirname(require.resolve('$pkg'))")" "$target/node_modules/"
done
cp "$(command -v node)" "$target/node"
cp "${NODE_LICENSE:-$(dirname "$(command -v node)")/../node_modules/node-bin-darwin-arm64/LICENSE}" "$target/NODE-LICENSE"
cat > "$target/Rehearse.command" <<'LAUNCH'
#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
unset NODE_PATH NODE_OPTIONS ELECTRON_OVERRIDE_DIST_PATH ELECTRON_RUN_AS_NODE ZINGO_PRIVATE_CONTACTS_FUNDED_PROFILE
export PATH=/usr/bin:/bin
for mode in signed-updates privacy-downgrade quick-send; do
  ./node scripts/private-contacts/ui-test.js "--$mode"
done
LAUNCH
chmod +x "$target/Rehearse.command"
