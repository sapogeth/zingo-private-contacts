# Questions judges may ask

**What's new here?** The current ZNS SDK already provides cached local name resolution. Zingo adds persistent continuity after an observed change, separately authenticated migrations, playback-safe payment reviews, native output-pool checks, and fixed shared snapshot retrieval over Nym. [SDK comparison](zns-sdk-comparison.md)

**What does the registry see?** Shared paginated requests and timing metadata. Payments, typed names and the list of monitored contacts stay outside those requests. Nym transports the requests; a complete response is still the registry's own view. [Trust model](trust-model.md)

**Can a valid update make a payment public?** It may propose a transparent address. A shielded-only preference blocks that change and separately checks the native proposal. The wallet requires human approval for a changed binding.

**What does Bonsai protect?** Experimental application-level contact authentication. Initial trust comes from separately confirming the recipient's public-key fingerprint. Existing Zcash consensus and transaction protections are upstream. [Protocol and attribution](bonsai-contact-updates.md)

**What payment was verified?** The production proposal rules were checked in funded local mock-regtest. The genuine public Mainnet and Testnet evidence is registry retrieval and wallet behavior. No public payment or explorer confirmation is asserted. [Payment scope](testnet-payment-evidence.md)

**Can I try it quickly?** Open the local static demo or run the offline judge command after building native prerequisites. [Judge guide](judge-guide.md)
