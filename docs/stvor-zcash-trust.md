# STVOR × Zcash local trust experiment

Private Contacts remains the primary wallet submission. The extension demonstrates that the same local decision interface can review an existing signed destination change and evaluate a scoped device grant. The desktop wallet now runs the same contact context checks as the SDK. The shared module takes an already verified contact record and checks network, name, pinned key, address binding, sequence, and the signed time window. Zingo applies its own receiver policy and rechecks signed-update acceptance and native proposal authorization. The CI build compares the byte-identical copies shipped in the standalone package and Electron. [Testnet receipt](testnet-payment-evidence.md) · [Local browser experiment](../demo/trust.html)

## Reuse review

The 20 December registry review downloaded the published tarballs and checked all five SHA-512 integrity values. It inspected package entries, declarations, compiled code and licensing metadata. [STVOR Core source at 93088d0](https://github.com/stvor-hq/core/tree/93088d074c1bc728e8d4e1ab580df6fa6e96b16f) · [Web3 SDK source at 759164b](https://github.com/sapogeth/web3-sdk/tree/759164b37fad5d58f6e3ba744613af608b19060a)

| Published package | Inspected interface and disposition |
| --- | --- |
| `@stvor/core@0.2.0` | MIT metadata. CJS and ESM with declarations. Reused `canonicalize`, `jwkThumbprint` and `verifyCanonical`. Test fixture signing also uses `generateKeyPair` and `signCanonical`. `verifyReceiptOffline` and `resolveKey` belong to the pre-existing receipt protocol and remain unused here. |
| `@stvor/verify@0.2.1` | MIT metadata. CLI entry in a two-file tarball. The public Core library is the narrower dependency. |
| `@stvor/client@0.2.1` | MIT metadata. CJS and ESM client with declarations, sourced from Core’s `stvor-sdk/` directory. Its service and receipt orchestration remain outside this package. |
| `@stvor/sdk@3.5.4` | MIT license. Separate SDK with CJS, ESM, web and ratchet entries. It is distinct from `@stvor/client`. None of its communication stack is required by the demo. |
| `@stvor/web3@0.3.0` | MIT metadata. ESM and WASM entries, including key/session and account-abstraction APIs. Its ML-KEM path is key encapsulation. The contact signature path uses the existing Bonsai WASM from Private Contacts. |

The new package locks STVOR Core and its dependency tree through an npm shrinkwrap. The device example uses STVOR RFC 8785 canonicalization. It selects the separate Bonsai verifier through trusted configuration. ES256 remains an explicitly compatible device mode. The contact adapter retains the original wire bytes, parameters, public test vector and browser WASM. The package can run offline after install. The browser page blocks outbound connections with its content security policy. It ships only public keys and signed examples.

## Scope

Device signatures use the STVOR RFC 8785 encoding of a separate versioned payload. The expected application, purpose, network, issuer, device, audience, resource and action come from local configuration. Tests exercise policy mismatches even when a signature is valid. Device replay protection requires a trusted store that atomically compares and updates the sequence. The shipped demonstration uses in-memory state. A page reload starts a new demonstration. A separate Node 22.13+ SQLite adapter persists replay floors and makes check-and-advance atomic across connections. The device consumer can supply a local list of revoked key fingerprints. Real enrollment, protected database ownership and distribution of updated revocations remain application responsibilities.

Contact verification returns REVIEW for an eligible signed change. Wallet policy, user approval and native authorization remain in Zingo. The synthetic Device Access example is an independent consumer. The verification API returns an unsigned report. A separate synthetic example signs a local decision with a dedicated ES256 key using STVOR Core and verifies it in another process. Hybrid signatures and communication policy attestations remain future work.

The pre-existing STVOR SDK and Private Contacts implementations are separate from the new Zcash-specific integration. On-chain post-quantum outputs serve a different purpose from this off-chain attestation experiment. [Zcash Foundation NU8 activation report](https://zfnd.org/nu8-is-live-post-quantum-signatures-arrive-on-zcash-mainnet) · [Build Weekend rules](https://buildz.cash/#rules)

## Demo sequence

Show the existing desktop receipt first. Then open the local trust page, choose **Review signed update**, and point to the unresolved wallet policy. Under **Device access**, request a different workspace to show a valid signature with a blocked scope. Check the intended workspace twice to show the grant accepted and then consumed. Allow 20–25 seconds for this optional segment. The [core wallet video script](core-video-script.md) still works independently.

The desktop Testnet receipt remains linked to the exact source that sent it. New integration evidence uses controlled fixtures with a simulated executor. The code and local artifacts in this branch can support future integration without changing the submission’s native payment path.
