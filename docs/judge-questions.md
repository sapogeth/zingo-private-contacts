# Questions judges may ask

**What's new here?** The current ZNS SDK already provides cached local name resolution. Zingo adds persistent continuity after an observed change, separately authenticated migrations, playback-safe payment reviews, native output-pool checks, and fixed shared snapshot retrieval over Nym. [SDK comparison](zns-sdk-comparison.md)

**What does the registry see?** Shared paginated requests and timing metadata. Payments, typed names and the list of monitored contacts stay outside those requests. Nym transports the requests; a complete response is still the registry's own view. [Trust model](trust-model.md)

**Can a valid update make a payment public?** It may propose a transparent address. A shielded-only preference blocks that change and separately checks the native proposal. The wallet requires human approval for a changed binding.

**What does Bonsai protect?** Experimental application-level contact authentication. Initial trust comes from separately confirming the recipient's public-key fingerprint. Existing Zcash consensus and transaction protections are upstream. [Protocol and attribution](bonsai-contact-updates.md)

**What payment was verified?** A real public Testnet payment delivered 0.0025 TAZ with three confirmations. The named review and broadcast used the existing wallet guard and native addon through a local Node harness. The explorer establishes block inclusion. The isolated wallets establish the shielded payment details. Funded local mock-regtest independently checks the exact proposal rules. [Payment scope](testnet-payment-evidence.md)

**Can I try it quickly?** Open the local static demo or run the offline judge command after building native prerequisites. [Judge guide](judge-guide.md)
