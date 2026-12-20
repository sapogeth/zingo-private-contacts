# Experimental Zcash Trust

Local verification for two applications. The same API returns separate signature, pinned key, scope, time, sequence and policy results.

- **Contact update** verifies the existing .zcontact version 1 with the same Bonsai WASM used in Private Contacts. A matching report returns REVIEW. The standalone adapter leaves wallet policy unevaluated. The wallet separately verifies the snapshot and receiver policy, obtains approval and recreates the native proposal.
- **Device access** verifies an ES256 attestation with STVOR Core. A valid, scoped grant can return ALLOW once. The sample checks a synthetic workspace and never opens a real resource.

## Run from source

```sh
npm ci --ignore-scripts
npm test
node examples/run.js
node examples/benchmark.js
```

Requires Node 22.12 or later for the browser-independent verifier. SQLite and the full test suite require Node 22.13 or later. Use the unpacked package’s examples for a runnable local installation.

```sh
npm install --ignore-scripts /absolute/path/to/stvor-zcash-trust-0.1.0.tgz
node node_modules/@stvor/zcash-trust/examples/run.js
```

## API

| Export | Use |
| --- | --- |
| `verifyAttestation(raw, policy)` | Selects the format from trusted application configuration. Returns a report with REVIEW, ALLOW or BLOCK. |
| `createBonsaiVerifier(binary)` | Instantiates the trusted, verification-only Private Contacts WASM and adapts its result. |
| `createCanonicalAttestation(payload)` | Validates a device payload and returns its RFC 8785 JSON string. |
| `createMemoryReplayStore()` | Implements monotonic check-and-consume within one process. |
| `evaluateTrust(kind, checks, reasons)` | Formats supplied check results. Use the verifier for actual security decisions. |
| `NOT_EVALUATED` | Distinguishes an unavailable check from success. |

The device signer signs the STVOR RFC 8785 UTF-8 encoding of the payload. The canonical envelope contains that payload and the STVOR base64url ES256 signature. See the [source example](examples/device-fixture.js). The application independently supplies the expected scope and P-256 key. It passes the current Unix time in seconds and an atomic replay store. The synthetic example uses a fixed clock. Sequence scope includes domain, purpose, network, issuer, subject, audience, resource and action. Key replacement keeps the sequence floor for the same scope. Use the optional `@stvor/zcash-trust/sqlite-replay` export for atomic, persistent floors on Node 22.13+. Protect the database path and manage keys independently. Device policy accepts a locally supplied `revokedKeyIds` list.

The Bonsai adapter requires a known WASM binary, pinned public key and fingerprint, expected contact and address pair, network, current time and trusted sequence floor. It checks eligibility for review without writing trust state. Zingo uses the same dependency-free context module in its existing reviewed native import path. The application build has no STVOR service or npm runtime dependency.

No wallet seed, network service, automatic payment, key recovery, hybrid signature or signed decision receipt is required. Device grants can use experimental Bonsai or the existing classical ES256 compatibility mode. The experimental Bonsai path concerns contact authentication. It provides no assurance about consensus or shielded transaction security.

## Bonsai access and local receipt examples

Run `node examples/read-workspace.js` to authorize a read from a synthetic localhost HTTP resource. The fixture demonstrates one successful read out of eight concurrent requests and rejection after the SQLite database is reopened. The fixed synthetic signing key is public and must never be used for actual resources.

Bonsai signs the UTF-8 RFC 8785 encoding of the version 1 device payload with the library context bytes `ZingoDeviceAccess/v1`. The grant stores the signature as lowercase hex and uses the SHA-256 fingerprint of the pinned 40-byte public key. The original contact format is unchanged. The verification-only WASM uses the existing Bonsai library version 0.4.0. Rebuild it with `cargo build --locked --release --manifest-path verifier-device/Cargo.toml --lib --target wasm32-unknown-unknown` from the repository root.

Run `node examples/decision-receipt.js` for a separate ES256 local decision receipt. It uses a dedicated synthetic issuer key and verifies the result in a second process against that public key. Altering the decision fails verification. A receipt authenticates an issuer statement. Its scope is limited to the signed decision and policy label. It contains no wallet data or attestation digest and makes no claim of a payment, ownership or independent policy correctness.

## Attribution

Pre-existing STVOR Core 0.2.0 supplies RFC 8785 serialization, ES256 and the full JWK thumbprint. Private Contacts supplies the existing Bonsai wire format and verifier. The new contribution is the application policy adapter, two runnable consumers and the shared offline demo. See [third-party notices](THIRD_PARTY_NOTICES.txt).
