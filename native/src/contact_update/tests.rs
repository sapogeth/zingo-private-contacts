use crate::contact_update::*;
use zcash_address::{ToAddress, ZcashAddress};
use zcash_protocol::consensus::NetworkType;
use zpq_blake2_160::{KeyMode, SigningKey, PUBLIC_KEY_BYTES, SIGNATURE_BYTES};

pub fn example_addresses() -> (String, String) {
    (
        ZcashAddress::from_transparent_p2pkh(NetworkType::Test, [1; 20]).to_string(),
        ZcashAddress::from_transparent_p2pkh(NetworkType::Test, [2; 20]).to_string(),
    )
}

#[test]
fn published_bonsai_vector_130() {
    let key = include_bytes!("../../testdata/bonsai-0.4.0/pk.bin");
    let message = include_bytes!("../../testdata/bonsai-0.4.0/130.msg");
    let signature = include_bytes!("../../testdata/bonsai-0.4.0/130.sig");
    assert_eq!(PUBLIC_KEY_BYTES, 40);
    assert_eq!(SIGNATURE_BYTES, 7_812);
    assert!(zpq_blake2_160::verify(key, message, &[], signature));
    assert!(!zpq_blake2_160::verify(key, message, CONTEXT, signature));
}

#[test]
fn contact_update_wire_format_and_signature() {
    let key = SigningKey::from_seed(KeyMode::Regular, &mut [0x42; 40], [0x81; 20]);
    let pk = hex::encode(key.public_key());
    let (previous, destination) = example_addresses();
    let mut record = Record {
        version: 1,
        record_type: "address-update".into(),
        algorithm: "bonsai".into(),
        revision: "0.4.0".into(),
        network: "test".into(),
        name: "alice".into(),
        previous,
        destination,
        key_id: fingerprint(&key.public_key()),
        sequence: 1,
        issued_at: 1,
        expires_at: 60,
        signature: String::new(),
    };
    let payload = record.payload().unwrap();
    assert_eq!(&payload[..3], &[1, 0, 14]);
    assert_eq!(&payload[payload.len() - 8..], &60u64.to_be_bytes());
    record.signature = hex::encode(key.sign(&payload, CONTEXT).unwrap());
    let raw = serde_json::to_vec(&record).unwrap();
    let valid = verify(&raw, &pk).ok().unwrap();
    assert_eq!(valid.name, "alice");
    assert_eq!(valid.destination_capability.kind, "legacy-transparent");

    assert_eq!(verify(&raw, &"00".repeat(40)).err(), Some(Error::WrongKey));
    let duplicate = format!(
        "{{\"version\":1,{}",
        &String::from_utf8(raw.clone()).unwrap()[1..]
    );
    assert_eq!(
        verify(duplicate.as_bytes(), &pk).err(),
        Some(Error::Malformed)
    );
    assert_eq!(
        verify(&[b' '; MAX_FILE + 1], &pk).err(),
        Some(Error::Oversized)
    );

    record.sequence = 2;
    assert_eq!(
        verify(&serde_json::to_vec(&record).unwrap(), &pk).err(),
        Some(Error::InvalidSignature)
    );
    record.sequence = 1;
    record.signature = "00".repeat(SIGNATURE_BYTES);
    assert_eq!(
        verify(&serde_json::to_vec(&record).unwrap(), &pk).err(),
        Some(Error::InvalidSignature)
    );
    record.revision = "0.3.0".into();
    assert_eq!(
        verify(&serde_json::to_vec(&record).unwrap(), &pk).err(),
        Some(Error::Algorithm)
    );
    record.version = 2;
    assert_eq!(
        verify(&serde_json::to_vec(&record).unwrap(), &pk).err(),
        Some(Error::Version)
    );
}

#[test]
fn decoded_network_and_transparent_capability() {
    let (test_address, _) = example_addresses();
    let parsed = classify(&test_address, "test").unwrap();
    assert_eq!(parsed.transparent_receiver, Some("p2pkh"));
    assert!(parsed.shielded_receivers.is_empty());
    assert_eq!(classify(&test_address, "main"), Err(Error::WrongNetwork));
    assert_eq!(classify("t1-invalid", "test"), Err(Error::InvalidAddress));

    use zcash_address::unified::{
        Address, Encoding, PqP2shReceiver, PqScheme, Receiver, Revision, Uitem,
    };
    use zcash_keys::address::UnifiedAddress;
    use zcash_keys::keys::UnifiedSpendingKey;
    use zcash_protocol::consensus::TEST_NETWORK;
    use zip32::{AccountId, Scope};

    let spending =
        UnifiedSpendingKey::from_seed(&TEST_NETWORK, &[19; 32], AccountId::ZERO).unwrap();
    let fvk = spending.to_unified_full_viewing_key();
    let orchard = fvk.orchard().unwrap().address_at(0u32, Scope::External);
    let ua = UnifiedAddress::from_receivers(Some(orchard), None, None, None, None)
        .unwrap()
        .encode(&TEST_NETWORK);
    assert_eq!(
        classify(&ua, "test").unwrap().shielded_receivers,
        ["orchard"]
    );
    let sapling = fvk.sapling().unwrap().default_address().1;
    let sapling = ZcashAddress::from_sapling(NetworkType::Test, sapling.to_bytes()).to_string();
    assert_eq!(
        classify(&sapling, "test").unwrap().shielded_receivers,
        ["sapling"]
    );

    let unknown = Address::try_from_items(
        Revision::R2,
        vec![
            Uitem::Data(Receiver::Orchard(orchard.to_raw_address_bytes())),
            Uitem::Data(Receiver::Unknown {
                typecode: 65530,
                data: vec![1, 2, 3],
            }),
        ],
    )
    .unwrap()
    .encode(&NetworkType::Test);
    assert!(classify(&unknown, "test").unwrap().unknown);

    // Public encoding fixtures only. No address key or proof of spendability.
    for scheme in [PqScheme::BONSAI, PqScheme::from_u8(0xff)] {
        let pq = Address::try_from_items(
            Revision::R2,
            vec![Uitem::Data(Receiver::PqP2sh(PqP2shReceiver::from_parts(
                scheme, [4; 32],
            )))],
        )
        .unwrap()
        .encode(&NetworkType::Test);
        let capability = classify(&pq, "test").unwrap();
        assert_eq!(capability.transparent_receiver, Some("pq-p2sh"));
        assert_eq!(capability.unknown, scheme != PqScheme::BONSAI);
    }
}

#[test]
fn mainnet_record_round_trip_with_independent_contact_key() {
    let key = SigningKey::from_seed(KeyMode::Regular, &mut [0x32; 40], [0x71; 20]);
    let address =
        |byte| ZcashAddress::from_transparent_p2pkh(NetworkType::Main, [byte; 20]).to_string();
    let mut record = Record {
        version: 1,
        record_type: "address-update".into(),
        algorithm: "bonsai".into(),
        revision: "0.4.0".into(),
        network: "main".into(),
        name: "alice".into(),
        previous: address(1),
        destination: address(2),
        key_id: fingerprint(&key.public_key()),
        sequence: 1,
        issued_at: 1,
        expires_at: 60,
        signature: String::new(),
    };
    let payload = record.payload().unwrap();
    record.signature = hex::encode(key.sign(&payload, CONTEXT).unwrap());
    let verified = verify(
        &serde_json::to_vec(&record).unwrap(),
        &hex::encode(key.public_key()),
    )
    .unwrap();
    assert_eq!(verified.network, "main");
    assert_eq!(verified.destination, record.destination);
    record.network = "test".into();
    assert!(matches!(record.payload(), Err(Error::WrongNetwork)));
}
