//! Application protocol. All signing and signature verification use Bonsai's public API.
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::time::Instant;
use zcash_address::{
    unified::{self, Container, Encoding},
    ZcashAddress,
};
use zingolib::data::parsed_address::{
    ParseAddressError, ParsedAddress, ParsedAddressKind, TransparentReceiverKind,
};
use zpq_blake2_160::{PUBLIC_KEY_BYTES, SIGNATURE_BYTES};

pub const CONTEXT: &[u8] = b"ZingoPrivateContacts/AddressUpdate/v1";
pub const MAX_FILE: usize = 18_000;
const MAX_ADDRESS: usize = 512;
const MAX_SEQUENCE: u64 = (1 << 53) - 1;
const MAX_LIFETIME: u64 = 30 * 86_400;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Error {
    Oversized,
    Malformed,
    Version,
    Algorithm,
    InvalidAddress,
    UnsupportedAddress,
    WrongNetwork,
    WrongKey,
    InvalidSignature,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Record {
    pub version: u8,
    pub record_type: String,
    pub algorithm: String,
    pub revision: String,
    pub network: String,
    pub name: String,
    pub previous: String,
    pub destination: String,
    pub key_id: String,
    pub sequence: u64,
    pub issued_at: u64,
    pub expires_at: u64,
    pub signature: String,
}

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

fn fixed_hex<const N: usize>(text: &str) -> Result<[u8; N], Error> {
    if text.len() != 2 * N
        || !text
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
    {
        return Err(Error::Malformed);
    }
    let mut bytes = [0; N];
    hex::decode_to_slice(text, &mut bytes).map_err(|_| Error::Malformed)?;
    Ok(bytes)
}

pub fn fingerprint(key: &[u8; PUBLIC_KEY_BYTES]) -> String {
    hex::encode(Sha256::digest(key))
}

impl Record {
    pub fn parse(input: &[u8]) -> Result<Self, Error> {
        if input.len() > MAX_FILE {
            return Err(Error::Oversized);
        }
        serde_json::from_slice(input).map_err(|_| Error::Malformed)
    }

    pub fn payload(&self) -> Result<Vec<u8>, Error> {
        if self.version != 1 || self.record_type != "address-update" {
            return Err(Error::Version);
        }
        if self.algorithm != "bonsai" || self.revision != "0.4.0" {
            return Err(Error::Algorithm);
        }
        if !matches!(self.network.as_str(), "test" | "main")
            || self.name.is_empty()
            || self.name.len() > 62
            || !self
                .name
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
            || self.previous == self.destination
            || !(1..=MAX_SEQUENCE).contains(&self.sequence)
            || self.issued_at == 0
            || self.expires_at > MAX_SEQUENCE
            || !matches!(
                self.expires_at.checked_sub(self.issued_at),
                Some(1..=MAX_LIFETIME)
            )
        {
            return Err(Error::Malformed);
        }
        let key_id = fixed_hex::<32>(&self.key_id)?;
        classify(&self.previous, &self.network)?;
        classify(&self.destination, &self.network)?;
        let mut bytes = vec![self.version];
        for field in [
            &self.record_type,
            &self.algorithm,
            &self.revision,
            &self.network,
            &self.name,
            &self.previous,
            &self.destination,
        ] {
            bytes.extend_from_slice(&(field.len() as u16).to_be_bytes());
            bytes.extend_from_slice(field.as_bytes());
        }
        bytes.extend_from_slice(&key_id);
        for number in [self.sequence, self.issued_at, self.expires_at] {
            bytes.extend_from_slice(&number.to_be_bytes());
        }
        Ok(bytes)
    }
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
    let record = Record::parse(input)?;
    let payload = record.payload()?;
    let key = fixed_hex::<PUBLIC_KEY_BYTES>(pinned_key)?;
    if fingerprint(&key) != record.key_id {
        return Err(Error::WrongKey);
    }
    let signature = fixed_hex::<SIGNATURE_BYTES>(&record.signature)?;
    let started = Instant::now();
    if !zpq_blake2_160::verify(&key, &payload, CONTEXT, &signature) {
        return Err(Error::InvalidSignature);
    }
    let verify_ms = started.elapsed().as_secs_f64() * 1000.0;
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
