//! Fixed ZNS calls through a dedicated client using the pinned Zingo Nym
//! transport. The caller cannot choose a host, supply a name, or request a
//! direct connection. TLS terminates at the registry, not at the Nym exit.
use std::sync::Mutex;
use std::time::Duration;

use bytes::Bytes;
use http_body_util::{BodyExt as _, Full, Limited};
use hyper_rustls::HttpsConnectorBuilder;
use hyper_util::{
    client::legacy::Client,
    rt::{TokioExecutor, TokioIo},
};
use neon::prelude::*;
use zl_netutils::nym::{NymClient, NymConfig};

use super::{spawn_promise, ZingolibError, RT};

const TESTNET_ENDPOINT: &str = "https://light.zcash.me/zns-testnet";
const MAINNET_ENDPOINT: &str = "https://light.zcash.me/zns-mainnet-test";
const PAGE_SIZE: u32 = 500;
const MAX_ROWS: u32 = 10_000;
const MAX_PAGE_BYTES: usize = 2 * 1024 * 1024;
const DEADLINE: Duration = Duration::from_secs(45);

static CLIENT: Mutex<Option<NymClient>> = Mutex::new(None);

pub(super) fn stop(mut cx: FunctionContext) -> JsResult<JsUndefined> {
    let client = CLIENT.lock().unwrap_or_else(|e| e.into_inner()).take();
    if let Some(client) = client {
        RT.spawn(async move { client.disconnect().await });
    }
    Ok(cx.undefined())
}

fn inconclusive() -> ZingolibError {
    ZingolibError::Read("ZNS request through Nym failed".to_string())
}

pub(super) fn page(mut cx: FunctionContext) -> JsResult<JsPromise> {
    if !super::MIXNET_ON.load(std::sync::atomic::Ordering::Acquire) {
        return cx.throw_error("Nym is off for this session");
    }
    let offset = cx.argument::<JsNumber>(0)?.value(&mut cx);
    let endpoint = if cx.len() >= 2 {
        let network = cx.argument::<JsString>(1)?.value(&mut cx);
        match network.as_str() {
            "test" => TESTNET_ENDPOINT,
            "main" => MAINNET_ENDPOINT,
            _ => return cx.throw_range_error("Unsupported ZNS network"),
        }
    } else {
        TESTNET_ENDPOINT
    };
    if !offset.is_finite()
        || offset < 0.0
        || offset >= f64::from(MAX_ROWS)
        || offset % f64::from(PAGE_SIZE) != 0.0
    {
        return cx.throw_range_error("Invalid ZNS page offset");
    }
    // Acquire the client synchronously before handing work to Tokio. A stop
    // can take this exact client even when the native task has yet to poll.
    let nym = {
        let _runtime = RT.enter();
        let mut client = CLIENT.lock().unwrap_or_else(|e| e.into_inner());
        client
            .get_or_insert_with(|| {
                NymClient::start(NymConfig {
                    cache: super::NYM_CACHE_DIR.get().map(|path| path.join("zns")),
                })
            })
            .clone()
    };
    spawn_promise(&mut cx, move || {
        RT.block_on(async move {
            tokio::time::timeout(DEADLINE, fetch(nym, offset as u32, endpoint))
                .await
                .map_err(|_| ZingolibError::Read("ZNS request through Nym timed out".to_string()))?
        })
    })
}

async fn fetch(nym: NymClient, offset: u32, endpoint: &str) -> Result<String, ZingolibError> {
    zl_netutils::crypto::ensure_default_crypto_provider();
    let mut tls = rustls::ClientConfig::builder()
        .with_root_certificates(rustls::RootCertStore::from_iter(
            webpki_roots::TLS_SERVER_ROOTS.iter().cloned(),
        ))
        .with_no_client_auth();
    tls.resumption = rustls::client::Resumption::disabled();
    let exit = tower::ServiceBuilder::new()
        .map_response(TokioIo::new)
        .service(nym.exit_connector());
    let https = HttpsConnectorBuilder::new()
        .with_tls_config(tls)
        .https_only()
        .enable_http1()
        .enable_http2()
        .wrap_connector(exit);
    let client = Client::builder(TokioExecutor::new())
        .pool_max_idle_per_host(0)
        .build(https);
    let body = serde_json::json!({
        "jsonrpc": "2.0", "id": 1, "method": "list_names",
        "params": {"limit": PAGE_SIZE, "offset": offset},
    });
    let request = http::Request::post(endpoint)
        .header(http::header::CONTENT_TYPE, "application/json")
        .body(Full::new(Bytes::from(body.to_string())))
        .map_err(|_| inconclusive())?;
    let response = client.request(request).await.map_err(|_| inconclusive())?;
    // The bare hyper client never follows redirects.
    if !response.status().is_success() {
        return Err(ZingolibError::Read(format!(
            "ZNS HTTP status through Nym: {}",
            response.status().as_u16()
        )));
    }
    let body = Limited::new(response.into_body(), MAX_PAGE_BYTES)
        .collect()
        .await
        .map_err(|_| inconclusive())?
        .to_bytes();
    String::from_utf8(body.to_vec()).map_err(|_| inconclusive())
}
