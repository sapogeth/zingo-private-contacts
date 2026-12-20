//! Verification-only ABI for device grants. The host owns the signed schema and trust policy.
mod context;
use std::cell::RefCell;
use zpq_blake2_160::{PUBLIC_KEY_BYTES, SIGNATURE_BYTES};

const MAX_MESSAGE: usize = 4096;
const PREFIX: usize = PUBLIC_KEY_BYTES + SIGNATURE_BYTES;
thread_local! {
    static INPUT: RefCell<[u8; PREFIX + MAX_MESSAGE]> = const { RefCell::new([0; PREFIX + MAX_MESSAGE]) };
}
#[no_mangle]
pub extern "C" fn input() -> *mut u8 {
    INPUT.with(|bytes| bytes.borrow_mut().as_mut_ptr())
}
#[no_mangle]
pub extern "C" fn verify(len: usize) -> u32 {
    if len == 0 || len > MAX_MESSAGE {
        return 0;
    }
    INPUT.with(|bytes| {
        let raw = bytes.borrow();
        zpq_blake2_160::verify(
            raw[..PUBLIC_KEY_BYTES].try_into().unwrap(),
            &raw[PREFIX..PREFIX + len],
            context::CONTEXT,
            raw[PUBLIC_KEY_BYTES..PREFIX].try_into().unwrap(),
        ) as u32
    })
}
