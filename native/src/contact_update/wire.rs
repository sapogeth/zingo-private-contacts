//! Shared by the wallet, offline CLI and standalone signature verifier.
//! Each host supplies address validation before signing or verification.
use super::classify;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use zpq_blake2_160::{PUBLIC_KEY_BYTES, SIGNATURE_BYTES};

pub const CONTEXT: &[u8] = b"ZingoPrivateContacts/AddressUpdate/v1";
pub const MAX_FILE: usize = 18_000;
pub const MAX_ADDRESS: usize = 512;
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

pub struct Checked {
    pub record: Record,
    payload: Vec<u8>,
    key: [u8; PUBLIC_KEY_BYTES],
    signature: [u8; SIGNATURE_BYTES],
}
impl Checked {
    pub fn prepare(input: &[u8], pinned_key: &str) -> Result<Self, Error> {
        let record = Record::parse(input)?;
        let payload = record.payload()?;
        let key = fixed_hex::<PUBLIC_KEY_BYTES>(pinned_key)?;
        if fingerprint(&key) != record.key_id {
            return Err(Error::WrongKey);
        }
        let signature = fixed_hex::<SIGNATURE_BYTES>(&record.signature)?;

        Ok(Self {
            record,
            payload,
            key,
            signature,
        })
    }
    pub fn verify_signature(&self) -> Result<(), Error> {
        if !zpq_blake2_160::verify(&self.key, &self.payload, CONTEXT, &self.signature) {
            return Err(Error::InvalidSignature);
        }
        Ok(())
    }
}
