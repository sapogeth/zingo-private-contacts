#[path = "../src/contact_update.rs"]
mod contact_update;

use contact_update::{fingerprint, verify, Record, CONTEXT, MAX_FILE};
use std::{
    error::Error,
    fs::{self, File, OpenOptions},
    io::{Read, Write},
    time::{Instant, SystemTime, UNIX_EPOCH},
};
use zcash_address::{ToAddress, ZcashAddress};
use zcash_protocol::consensus::NetworkType;
use zeroize::Zeroizing;
use zpq_blake2_160::{KeyMode, SigningKey, PUBLIC_KEY_BYTES, SIGNATURE_BYTES};

type Result<T> = std::result::Result<T, Box<dyn Error>>;

const KEY_TAG: &[u8] = b"ZingoContactKey/0.4.0/Regular\0";

fn secret_key(seed: &mut [u8; 60]) -> SigningKey {
    let (secret, public) = seed.split_at_mut(40);
    SigningKey::from_seed(
        KeyMode::Regular,
        secret.try_into().unwrap(),
        public.try_into().unwrap(),
    )
}

fn key_from_file(path: &str) -> Result<SigningKey> {
    let file = File::open(path)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if file.metadata()?.permissions().mode() & 0o077 != 0 {
            return Err("key file must be private (0600)".into());
        }
    }
    let mut buf = Zeroizing::new(Vec::new());
    file.take((KEY_TAG.len() + 61) as u64)
        .read_to_end(&mut buf)?;
    let bytes = buf
        .strip_prefix(KEY_TAG)
        .ok_or("unsupported key file revision")?;
    let mut seed = Zeroizing::new(<[u8; 60]>::try_from(bytes)?);
    Ok(secret_key(&mut seed))
}

fn key_generate(path: &str) -> Result<SigningKey> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        let mut seed = Zeroizing::new([0u8; 60]);
        getrandom::fill(seed.as_mut()).map_err(|_| "OS randomness unavailable")?;
        let mut file = OpenOptions::new()
            .create_new(true)
            .write(true)
            .mode(0o600)
            .open(path)?;
        file.write_all(KEY_TAG)?;
        file.write_all(seed.as_ref())?;
        file.sync_all()?;
        Ok(secret_key(&mut seed))
    }
    #[cfg(not(unix))]
    {
        let _ = path;
        Err("this example only creates private key files on Unix".into())
    }
}

fn write_new(path: &str, data: &[u8]) -> Result<()> {
    OpenOptions::new()
        .create_new(true)
        .write(true)
        .open(path)?
        .write_all(data)?;
    Ok(())
}

fn now() -> Result<u64> {
    Ok(SystemTime::now().duration_since(UNIX_EPOCH)?.as_secs())
}

fn make_record(
    key: &SigningKey,
    network: &str,
    name: &str,
    previous: &str,
    destination: &str,
    sequence: u64,
    issued_at: u64,
    expires_at: u64,
) -> Record {
    Record {
        version: 1,
        record_type: "address-update".into(),
        algorithm: "bonsai".into(),
        revision: "0.4.0".into(),
        network: network.into(),
        name: name.into(),
        previous: previous.into(),
        destination: destination.into(),
        key_id: fingerprint(&key.public_key()),
        sequence,
        issued_at,
        expires_at,
        signature: String::new(),
    }
}

fn sign(key: &SigningKey, record: &mut Record) -> Result<()> {
    let payload = record.payload().map_err(|error| format!("{error:?}"))?;
    record.signature = hex::encode(
        key.sign(&payload, CONTEXT)
            .map_err(|error| format!("{error:?}"))?,
    );
    Ok(())
}

fn fixture(key: &SigningKey) -> Record {
    let address =
        |byte| ZcashAddress::from_transparent_p2pkh(NetworkType::Test, [byte; 20]).to_string();
    let issued_at = now().expect("clock after UNIX epoch");
    make_record(
        key,
        "test",
        "alice",
        &address(1),
        &address(2),
        1,
        issued_at,
        issued_at + 86_400,
    )
}

// Synthetic address used only to prove the shielded-to-transparent UX.
fn privacy_fixture(key: &SigningKey) -> Record {
    use zcash_keys::{address::UnifiedAddress, keys::UnifiedSpendingKey};
    use zcash_protocol::consensus::TEST_NETWORK;
    use zip32::{AccountId, Scope};

    let wallet_key = UnifiedSpendingKey::from_seed(&TEST_NETWORK, &[19; 32], AccountId::ZERO)
        .expect("public test wallet seed");
    let fvk = wallet_key.to_unified_full_viewing_key();
    let orchard = fvk
        .orchard()
        .expect("Orchard is enabled")
        .address_at(0u32, Scope::External);
    let previous = UnifiedAddress::from_receivers(Some(orchard), None, None, None, None)
        .expect("test receiver")
        .encode(&TEST_NETWORK);
    let mut record = fixture(key);
    record.previous = previous;
    record
}

fn fixture_address(index: u32) -> String {
    let mut bytes = [0x71; 20];
    bytes[..4].copy_from_slice(&index.to_be_bytes());
    ZcashAddress::from_transparent_p2pkh(NetworkType::Test, bytes).to_string()
}

fn judge_fixtures(action: &str, directory: &str) -> Result<()> {
    fs::create_dir(directory)?;
    let key = SigningKey::from_seed(KeyMode::Regular, &mut [0x42; 40], [0x81; 20]);
    let public = key.public_key();
    let diversity = action == "diversity-fixture";
    for (index, name) in ["alice", "contact2", "contact3"].iter().enumerate() {
        let mut record = if !diversity && index == 2 {
            privacy_fixture(&key)
        } else {
            fixture(&key)
        };
        record.name = (*name).into();
        if diversity {
            record.previous = fixture_address(index as u32);
        } else if index == 1 {
            record.previous = fixture_address(10_004);
        }
        record.destination = fixture_address(10_000 + index as u32);
        sign(&key, &mut record)?;
        let suffix = if index == 0 {
            String::new()
        } else {
            format!("-{}", index + 1)
        };
        write_new(
            &format!("{directory}/valid{suffix}.zcontact"),
            &serde_json::to_vec(&record)?,
        )?;
        if index == 0 {
            record.signature.replace_range(
                ..2,
                if &record.signature[..2] == "00" {
                    "01"
                } else {
                    "00"
                },
            );
            write_new(
                &format!("{directory}/invalid.zcontact"),
                &serde_json::to_vec(&record)?,
            )?;
        }
    }
    if diversity {
        let addresses: Vec<_> = (0..10_000).map(fixture_address).collect();
        write_new(
            &format!("{directory}/addresses.json"),
            &serde_json::to_vec(&addresses)?,
        )?;
    }
    println!(
        "{}",
        serde_json::json!({"synthetic": true, "publicKey": hex::encode(public), "fingerprint": fingerprint(&public)})
    );
    Ok(())
}

fn benchmark() -> Result<()> {
    const SAMPLES: usize = 30;
    const WARMUP: usize = 5;
    let mut key_ms = Vec::new();
    let mut sign_ms = Vec::new();
    let mut verify_ms = Vec::new();
    let mut pipeline_ms = Vec::new();
    let mut record_bytes = 0;
    let mut cold = None;
    for index in 0..(SAMPLES + WARMUP + 1) {
        let mut seed = Zeroizing::new([0u8; 60]);
        getrandom::fill(seed.as_mut()).map_err(|_| "OS randomness unavailable")?;
        let start = Instant::now();
        let key = secret_key(&mut seed);
        let generation = start.elapsed().as_secs_f64() * 1000.0;
        let mut record = fixture(&key);
        let start = Instant::now();
        sign(&key, &mut record)?;
        let signing = start.elapsed().as_secs_f64() * 1000.0;
        let bytes = serde_json::to_vec(&record)?;
        record_bytes = bytes.len();
        let start = Instant::now();
        let verified =
            verify(&bytes, &hex::encode(key.public_key())).map_err(|error| format!("{error:?}"))?;
        let pipeline = start.elapsed().as_secs_f64() * 1000.0;
        if index == 0 {
            cold = Some(
                serde_json::json!({ "keyGenerationMs": generation, "signMs": signing, "verifyMs": verified.verify_ms, "pipelineMs": pipeline }),
            );
        }
        if index > WARMUP {
            key_ms.push(generation);
            sign_ms.push(signing);
            verify_ms.push(verified.verify_ms);
            pipeline_ms.push(pipeline);
        }
    }
    let summary = |samples: Vec<f64>| {
        let mut sorted = samples.clone();
        sorted.sort_by(f64::total_cmp);
        let n = sorted.len();
        serde_json::json!({
            "medianMs": (sorted[(n - 1) / 2] + sorted[n / 2]) / 2.,
            "p95Ms": sorted[(n * 95).div_ceil(100) - 1],
            "samplesMs": samples,
        })
    };
    println!(
        "{}",
        serde_json::to_string_pretty(&serde_json::json!({
            "provenance": "synthetic, local release-mode Rust",
            "dependency": "zpq-blake2-160 0.4.0",
            "warmup": WARMUP,
            "samples": SAMPLES,
            "keyBytes": PUBLIC_KEY_BYTES,
            "signatureBytes": SIGNATURE_BYTES,
            "recordBytes": record_bytes,
            "cold": cold,
            "keyGeneration": summary(key_ms),
            "sign": summary(sign_ms),
            "verify": summary(verify_ms),
            "verifyPipeline": summary(pipeline_ms),
        }))?
    );
    Ok(())
}

fn run(args: &[String]) -> Result<()> {
    match args {
        [action, path] if action == "keygen" || action == "public" => {
            let key = if action == "keygen" { key_generate(path)? } else { key_from_file(path)? };
            println!("{}", serde_json::json!({ "publicKey": hex::encode(key.public_key()), "fingerprint": fingerprint(&key.public_key()) }));
        }
        [action, path, network, name, previous, destination, seq, expiry, output] if action == "sign" => {
            let key = key_from_file(path)?;
            let mut record = make_record(&key, network, name, previous, destination, seq.parse()?, now()?, expiry.parse()?);
            sign(&key, &mut record)?;
            write_new(output, &serde_json::to_vec_pretty(&record)?)?;
        }
        [action, key, file] if action == "verify" => {
            let mut bytes = Vec::new();
            File::open(file)?.take((MAX_FILE + 1) as u64).read_to_end(&mut bytes)?;
            let update = verify(&bytes, key).map_err(|error| format!("{error:?}"))?;
            println!("{}", serde_json::to_string_pretty(&update)?);
        }
        [action, directory] if action == "browser-fixture" => {
            fs::create_dir(directory)?;
            let key = SigningKey::from_seed(KeyMode::Regular, &mut [0x42; 40], [0x81; 20]);
            let other = SigningKey::from_seed(KeyMode::Regular, &mut [0x43; 40], [0x82; 20]);
            let mut record = fixture(&key);
            // Fixed teaching clock, 2026-12-20 UTC. Never enroll these public fixtures.
            record.issued_at = 1797724800;
            record.expires_at = record.issued_at + 86400;
            sign(&key, &mut record)?;
            write_new(&format!("{directory}/alice.zcontact"), &serde_json::to_vec_pretty(&record)?)?;
            record.issued_at -= 172800;
            record.expires_at -= 172800;
            sign(&key, &mut record)?;
            write_new(&format!("{directory}/expired.zcontact"), &serde_json::to_vec_pretty(&record)?)?;
            write_new(&format!("{directory}/keys.json"), &serde_json::to_vec_pretty(&serde_json::json!({
                "publicKey":hex::encode(key.public_key()), "otherPublicKey":hex::encode(other.public_key())
            }))?)?;
        }
        [action, directory] if action == "fixture" || action == "privacy-fixture" => {
            fs::create_dir(directory)?;
            let key = SigningKey::from_seed(KeyMode::Regular, &mut [0x42; 40], [0x81; 20]);
            let public = key.public_key();
            let mut record = if action == "privacy-fixture" { privacy_fixture(&key) } else { fixture(&key) };
            sign(&key, &mut record)?;
            write_new(&format!("{directory}/valid.zcontact"), &serde_json::to_vec_pretty(&record)?)?;
            for index in 2..=3 {
                let mut extra = fixture(&key);
                extra.name = format!("contact{index}");
                sign(&key, &mut extra)?;
                write_new(&format!("{directory}/valid-{index}.zcontact"), &serde_json::to_vec_pretty(&extra)?)?;
            }
            record.signature.replace_range(..2, if &record.signature[..2] == "00" { "01" } else { "00" });
            write_new(&format!("{directory}/invalid.zcontact"), &serde_json::to_vec_pretty(&record)?)?;
            println!("{}", serde_json::json!({ "synthetic": true, "publicKey": hex::encode(public), "fingerprint": fingerprint(&public), "previousAddress": record.previous }));
        }
        [action, directory] if action == "diversity-fixture" || action == "business-fixture" => judge_fixtures(action, directory)?,
        [action] if action == "benchmark" => benchmark()?,
        _ => return Err("Use keygen <key-file>, public <key-file>, sign <key-file> <test|main> <name> <old> <new> <sequence> <expiry-unix-seconds> <output.zcontact>, verify <public-key-hex> <update.zcontact>, fixture <new-directory>, privacy-fixture <new-directory>, diversity-fixture <new-directory>, business-fixture <new-directory>, browser-fixture <new-directory>, or benchmark".into()),
    }
    Ok(())
}

fn main() -> std::process::ExitCode {
    if let Err(error) = run(&std::env::args().skip(1).collect::<Vec<_>>()) {
        eprintln!("Contact key command failed: {error}");
        return std::process::ExitCode::FAILURE;
    }
    std::process::ExitCode::SUCCESS
}
