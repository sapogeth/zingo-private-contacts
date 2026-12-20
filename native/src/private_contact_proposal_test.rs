//! Regtest proposal evidence. The only funding comes from the in-process mock
//! indexer. The tested wallet never creates, signs, or broadcasts a payment.
use super::*;
use zcash_protocol::PoolType;
use zingolib::testutils::{
    lightclient::get_base_address,
    mock_indexer::MockNet,
    test_vectors::seeds::{CHIMNEY_BETTER_SEED, HOSPITAL_MUSEUM_SEED},
};

#[test]
fn funded_private_contact_proposal_matches_exact_payment_and_never_broadcasts() {
    RT.block_on(async {
        let mut net = MockNet::launch().await;
        let mut wallet = net.client(HOSPITAL_MUSEUM_SEED, None).await;
        let receiver = get_base_address(&wallet, PoolType::ORCHARD).await;
        net.chain.write().await.mine_empty_blocks(1);
        let funding = net
            .funding_transaction(vec![(&receiver, 100_000, None)])
            .await;
        {
            let mut chain = net.chain.write().await;
            chain.mine_block(vec![funding]);
            chain.mine_empty_blocks(1);
        }
        wallet
            .sync_and_await()
            .await
            .expect("regtest funding must scan");

        let payee = net.client(CHIMNEY_BETTER_SEED, None).await;
        let recipient = get_base_address(&payee, PoolType::ORCHARD).await;
        assert_eq!(
            parse_address_json(&recipient)["chain_name"].as_str(),
            Some("regtest")
        );
        let request = |address: &str, amount, memo: &str| {
            let mut receivers = Receivers::new();
            receivers.push(zingolib::data::receivers::Receiver {
                recipient_address: ZcashAddress::try_from_encoded(address)
                    .expect("fixture receiver"),
                amount: Zatoshis::const_from_u64(amount),
                memo: Some(MemoBytes::from_bytes(memo.as_bytes()).expect("fixture memo")),
            });
            transaction_request_from_receivers(receivers).expect("valid ZIP-321 payment")
        };
        let reviewed = request(&recipient, 25_000, "verified");
        let proposal = wallet
            .propose_send(reviewed.clone(), AccountId::ZERO)
            .await
            .expect("funded regtest must create a real proposal");
        assert!(proposal_matches_payment(&proposal, &reviewed));
        assert!(proposal_has_shielded_outputs(&proposal, &[0]));
        assert_eq!(reviewed_payment_pools(&proposal).unwrap(), ["Ironwood"]);
        assert!(!proposal_has_shielded_outputs(&proposal, &[1]));
        assert!(!proposal_matches_payment(
            &proposal,
            &request(&receiver, 25_000, "verified")
        ));
        assert!(!proposal_matches_payment(
            &proposal,
            &request(&recipient, 25_001, "verified")
        ));
        assert!(!proposal_matches_payment(
            &proposal,
            &request(&recipient, 25_000, "different")
        ));
        let fee = zingolib::data::proposal::total_fee(&proposal).expect("real ZIP-317 fee");
        assert_eq!(fee.into_u64(), 10_000);
        wallet.clear_proposal().await;
        if std::env::var_os("ZINGO_CONTACT_PROPOSAL_BENCHMARK").is_some() {
            let mut samples = Vec::with_capacity(30);
            for iteration in 0..35 {
                let start = std::time::Instant::now();
                let measured = wallet
                    .propose_send(reviewed.clone(), AccountId::ZERO)
                    .await
                    .expect("same funded mock-regtest proposal");
                assert!(proposal_matches_payment(&measured, &reviewed));
                assert!(proposal_has_shielded_outputs(&measured, &[0]));
                assert_eq!(zingolib::data::proposal::total_fee(&measured).unwrap().into_u64(), 10_000);
                wallet.clear_proposal().await;
                if iteration >= 5 {
                    samples.push(start.elapsed().as_secs_f64() * 1_000.0);
                }
            }
            let mut sorted = samples.clone();
            sorted.sort_by(f64::total_cmp);
            println!("{}", serde_json::json!({
                "provenance": "funded local mock-regtest; proposal, exact outputs, shielded pool, fee and clear",
                "warmups": 5,
                "medianMs": (sorted[14] + sorted[15]) / 2.0,
                "p95Ms": sorted[28],
                "samplesMs": samples,
                "broadcast": false,
            }));
        }
        let next_review = request(&receiver, 26_000, "fresh review");
        let replacement = wallet
            .propose_send(next_review.clone(), AccountId::ZERO)
            .await
            .expect("cancelling a proposal permits a replacement");
        assert!(proposal_matches_payment(&replacement, &next_review));
        assert!(!proposal_matches_payment(&replacement, &reviewed));
        assert_eq!(
            zingolib::data::proposal::total_fee(&replacement)
                .unwrap()
                .into_u64(),
            10_000
        );
        wallet.clear_proposal().await;

        let transparent = get_base_address(&payee, PoolType::Transparent).await;
        let transparent_request =
            transaction_request_from_receivers(vec![zingolib::data::receivers::Receiver {
                recipient_address: ZcashAddress::try_from_encoded(&transparent)
                    .expect("transparent fixture"),
                amount: Zatoshis::const_from_u64(25_000),
                memo: None,
            }])
            .expect("valid transparent request");
        let transparent_proposal = wallet
            .propose_send(transparent_request.clone(), AccountId::ZERO)
            .await
            .expect("funded regtest must construct a transparent proposal");
        assert!(proposal_matches_payment(
            &transparent_proposal,
            &transparent_request
        ));
        assert!(!proposal_has_shielded_outputs(&transparent_proposal, &[0]));
        assert_eq!(reviewed_payment_pools(&transparent_proposal).unwrap(), ["Transparent"]);
        wallet.clear_proposal().await;
        assert_eq!(net.chain.read().await.mempool_len(), 0);
    });
}
