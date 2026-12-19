#!/usr/bin/env bash
# Keep this contribution's formatting gate independent of upstream formatting conventions.
set -euo pipefail
base=${1:-HEAD^}
if ! git rev-parse --verify --quiet "${base}^{commit}" >/dev/null; then
  base=HEAD^
fi

javascript=()
rust=()
while IFS= read -r file; do
  case "$file" in
    public/privateContacts.js|public/contactSentinel.js|src/components/addressBook/components/ContactSentinel.*|scripts/private-contacts-live.js|scripts/private-contacts/*.js|src/components/send/components/PrivateContactModal.tsx|src/components/send/components/SendConfirmModal.tsx|src/components/send/components/SendConfirmModal.module.css|src/components/send/useSendFlow.ts)
      javascript+=("$file")
      ;;
    native/src/zns_nym.rs|native/src/private_contact_proposal_test.rs)
      rust+=("$file")
      ;;
  esac
done < <(git diff --name-only --diff-filter=ACM "$base")

if [[ ${#javascript[@]} -gt 0 ]]; then
  node_modules/.bin/prettier --check "${javascript[@]}"
fi
if [[ ${#rust[@]} -gt 0 ]]; then
  rustfmt --edition 2021 --check "${rust[@]}"
fi
