//! Application protocol. All signing and signature verification use Bonsai's public API.
use serde::Serialize;
use std::time::Instant;
use zcash_address::{
    unified::{self, Container, Encoding},
    ZcashAddress,
};
use zingolib::data::parsed_address::{
    ParseAddressError, ParsedAddress, ParsedAddressKind, TransparentReceiverKind,
};

#[path = "contact_update/wire.rs"]
mod wire;
#[allow(unused_imports)]
pub use wire::{fingerprint, Error, Record, CONTEXT, MAX_ADDRESS, MAX_FILE};

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Capability {
    pub kind: &'static str,
    pub shielded_receivers: Vec<&'static str>,
    pub transparent_receiver: Option<&'static str>,
    pub unknown: bool,
    pub expiry_height: Option<u32>,
    pub expiry_time: Option<u64>,
}

pub fn classify(address: &str, chain: &str) -> Result<Capability, Error> {
    if address.len() > MAX_ADDRESS || !address.is_ascii() {
        return Err(Error::InvalidAddress);
    }
    let encoded = ZcashAddress::try_from_encoded(address).map_err(|_| Error::InvalidAddress)?;
    if encoded.to_string() != address {
        return Err(Error::InvalidAddress);
    }
    let parsed = address
        .parse::<ParsedAddress>()
        .map_err(|error| match error {
            ParseAddressError::Unsupported(_) => Error::UnsupportedAddress,
            _ => Error::InvalidAddress,
        })?;
    use zcash_protocol::consensus::NetworkType;
    if !matches!(
        (chain, parsed.chain),
        ("test", NetworkType::Test) | ("main", NetworkType::Main)
    ) {
        return Err(Error::WrongNetwork);
    }
    let transparent_receiver = parsed.kind.transparent_receiver().map(|kind| match kind {
        TransparentReceiverKind::P2pkh => "p2pkh",
        TransparentReceiverKind::P2sh => "p2sh",
        TransparentReceiverKind::PqP2sh => "pq-p2sh",
        _ => "unknown",
    });
    let mut info = Capability {
        kind: "legacy-transparent",
        shielded_receivers: vec![],
        transparent_receiver,
        unknown: transparent_receiver == Some("unknown"),
        expiry_height: None,
        expiry_time: None,
    };
    match parsed.kind {
        ParsedAddressKind::Sapling => {
            info.kind = "sapling";
            info.shielded_receivers.push("sapling");
        }
        ParsedAddressKind::P2pkh | ParsedAddressKind::P2sh => {}
        ParsedAddressKind::Tex => info.kind = "tex",
        ParsedAddressKind::Unified(ua) => {
            info.shielded_receivers = ua
                .receivers_available()
                .into_iter()
                .filter(|pool| *pool != "transparent")
                .collect();
            info.kind =
                if info.shielded_receivers.is_empty() && transparent_receiver == Some("pq-p2sh") {
                    "pq-transparent"
                } else {
                    "unified"
                };
            info.unknown |= !ua.unknown_receivers.is_empty();
            if transparent_receiver == Some("pq-p2sh") {
                let (_, _, encoding) =
                    unified::Address::decode(address).map_err(|_| Error::InvalidAddress)?;
                info.unknown |= !encoding.items().iter().any(|item| matches!(
                    item, unified::Receiver::PqP2sh(receiver) if receiver.scheme() == unified::PqScheme::BONSAI
                ));
            }
            info.expiry_height = ua.expiry_height;
            info.expiry_time = ua.expiry_time;
        }
        _ => return Err(Error::UnsupportedAddress),
    }
    Ok(info)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Verified {
    pub network: String,
    pub name: String,
    pub previous: String,
    pub destination: String,
    pub key_id: String,
    pub sequence: u64,
    pub issued_at: u64,
    pub expires_at: u64,
    pub previous_capability: Capability,
    pub destination_capability: Capability,
    pub verify_ms: f64,
}

pub fn verify(input: &[u8], pinned_key: &str) -> Result<Verified, Error> {
    let checked = wire::Checked::prepare(input, pinned_key)?;
    let started = Instant::now();
    checked.verify_signature()?;
    let verify_ms = started.elapsed().as_secs_f64() * 1000.0;
    let record = checked.record;
    Ok(Verified {
        previous_capability: classify(&record.previous, &record.network)?,
        destination_capability: classify(&record.destination, &record.network)?,
        network: record.network,
        name: record.name,
        previous: record.previous,
        destination: record.destination,
        key_id: record.key_id,
        sequence: record.sequence,
        issued_at: record.issued_at,
        expires_at: record.expires_at,
        verify_ms,
    })
}
