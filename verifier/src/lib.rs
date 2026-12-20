//! Browser-only public record check. The wallet keeps its full Zingolib policy.
#[path = "../../native/src/contact_update/wire.rs"]
mod wire;
use std::cell::RefCell;
use wire::{Checked, Error, MAX_FILE};
use zcash_address::{unified, ConversionError, TryFromAddress, ZcashAddress};
use zcash_protocol::consensus::NetworkType;

struct Recipient;
macro_rules! accept {
    ($name:ident, $ty:ty) => {
        fn $name(_: NetworkType, _: $ty) -> Result<Self, ConversionError<Self::Error>> {
            Ok(Recipient)
        }
    };
}
impl TryFromAddress for Recipient {
    type Error = ();
    accept!(try_from_unified, unified::Address);
    accept!(try_from_sapling, [u8; 43]);
    accept!(try_from_transparent_p2pkh, [u8; 20]);
    accept!(try_from_transparent_p2sh, [u8; 20]);
    accept!(try_from_tex, [u8; 20]);
}
fn classify(address: &str, chain: &str) -> Result<(), Error> {
    if address.len() > wire::MAX_ADDRESS || !address.is_ascii() {
        return Err(Error::InvalidAddress);
    }
    let parsed = ZcashAddress::try_from_encoded(address).map_err(|_| Error::InvalidAddress)?;
    if parsed.to_string() != address {
        return Err(Error::InvalidAddress);
    }
    let network = match chain {
        "test" => NetworkType::Test,
        "main" => NetworkType::Main,
        _ => return Err(Error::WrongNetwork),
    };
    parsed
        .convert_if_network::<Recipient>(network)
        .map_err(|e| match e {
            ConversionError::IncorrectNetwork { .. } => Error::WrongNetwork,
            _ => Error::UnsupportedAddress,
        })?;
    Ok(())
}

// Single worker, fixed-size input buffer. The first 80 bytes are public key hex.
thread_local! {
    static INPUT: RefCell<[u8; MAX_FILE+80]> = const {RefCell::new([0;MAX_FILE+80])};
}
#[no_mangle]
pub extern "C" fn input() -> *mut u8 {
    INPUT.with(|bytes| bytes.borrow_mut().as_mut_ptr())
}
fn check(bytes: &[u8], len: usize) -> Result<(), Error> {
    let key = std::str::from_utf8(&bytes[..80]).map_err(|_| Error::Malformed)?;
    let raw = bytes[80..].get(..len).ok_or(Error::Oversized)?;
    let checked = Checked::prepare(raw, key)?;
    checked.verify_signature()?;
    Ok(())
}
#[no_mangle]
pub extern "C" fn verify(len: usize) -> u32 {
    INPUT.with(|bytes| match check(&*bytes.borrow(), len) {
        Ok(()) => 1,
        Err(Error::WrongKey) => 2,
        Err(Error::InvalidSignature) => 3,
        Err(_) => 0,
    })
}
