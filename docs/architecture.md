# Architecture

```mermaid
flowchart LR
    W["Opened native wallet and chain"] --> E["Electron main wallet/network scope"]
    Z["ZNS registry"] -->|Shared bounded listing via Nym| E
    E --> L["Validated, expiring in-memory name snapshot"]
    L --> S["Contact Sentinel and protected local trust"]
    F["Offline signed address update"] --> B["Published native Bonsai verifier"]
    B --> S
    S --> P["Native ZIP 321 proposal and shielded-output check"]
    S <--> U["Address Book, Send, Quick Send"]
    P --> U
```

Electron starts a single scheduler for the active native wallet. Retirement clears its snapshot, stops the dedicated Nym client and invalidates payment and migration tokens. It ignores old results via an abort signal, registry lifetime and review revision. Validation is asynchronous and batches native decoding by 16; previously validated addresses are reused only within the accepted active snapshot. Mainnet and Testnet share the state machine with separate fixed transport endpoints and protected storage keys.

The renderer IPC can search accepted data, independently verify, enroll a public key, review a signed update or request a native proposal. The native signer and verifier operate on the existing version-1 signed file; the clipboard or a public QR transports only enrollment information. Mainnet proposal preview has no named execution entry point enabled. [Trust model](trust-model.md) · [Review stages](upstream-integration.md)
