//! Offline fixture generation only. Uses a public synthetic seed. Never use it for real keys.
#[path = "../context.rs"]
mod context;
use sha2::{Digest, Sha256};
use zpq_blake2_160::{KeyMode, SigningKey};

fn main() {
    let key = SigningKey::from_seed(KeyMode::Regular, &mut [17; 40], [44; 20]);
    let public_key = key.public_key();
    let key_id = hex::encode(Sha256::digest(public_key));
    // All values are ASCII labels and safe integers. serde_json's ordered object
    // yields the same bytes as JCS for these fixed fixture values.
    let payload = serde_json::json!({
        "version": 1, "algorithm": "bonsai", "domain": "stvor.example.access",
        "purpose": "device-access", "network": "test", "issuer": "demo-issuer",
        "subject": "demo-device", "audience": "local-console", "resource": "workspace:demo",
        "action": "read", "keyId": key_id, "sequence": 1,
        "issuedAt": 1797767940, "expiresAt": 1797768060
    });
    let message = serde_json::to_vec(&payload).unwrap();
    let signature = key.sign(&message, context::CONTEXT).unwrap();
    let expected = serde_json::json!({
        "domain": "stvor.example.access", "purpose": "device-access", "network": "test",
        "issuer": "demo-issuer", "subject": "demo-device", "audience": "local-console",
        "resource": "workspace:demo", "action": "read"
    });
    let raw = serde_json::json!({ "payload": payload, "signature": hex::encode(signature) }).to_string();
    println!("{}", serde_json::json!({
        "raw": raw, "key": hex::encode(public_key), "now": 1797768000, "expected": expected
    }));
}
