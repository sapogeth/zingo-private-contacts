"use strict";
// A disposable worker keeps verification away from the UI, including file://.
function verifyPublicRecord() {
  self.onmessage = async ({ data: { wasm, bytes, key, benchmark } }) => {
    try {
      const binary = Uint8Array.from(atob(wasm), (c) => c.charCodeAt(0));
      const initializing = performance.now();
      const { instance } = await WebAssembly.instantiate(binary);
      const initMs = performance.now() - initializing;
      const { memory, input, verify } = instance.exports;
      const buffer = new Uint8Array(memory.buffer, input(), 18080);
      buffer.set(new TextEncoder().encode(key));
      buffer.set(bytes, 80);
      const start = performance.now();
      const result = verify(bytes.length);
      const wasmMs = performance.now() - start;
      let samples;
      if (benchmark && result === 1) {
        samples = [];
        for (let i = 0; i < 35; i++) {
          const before = performance.now();
          if (verify(bytes.length) !== 1) throw Error("Verification failed");
          if (i >= 5) samples.push(performance.now() - before);
        }
        samples.sort((a, b) => a - b);
      }
      const digest = await crypto.subtle.digest(
        "SHA-256",
        Uint8Array.from(key.match(/../g), (part) => parseInt(part, 16)),
      );
      const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      self.postMessage({
        result,
        fingerprint,
        wasmMs,
        initMs,
        sizes: [binary.byteLength, memory.buffer.byteLength, bytes.byteLength],
        samples,
      });
    } catch {
      self.postMessage({ result: -1 });
    }
  };
}

(() => {
  const get = (id) => document.getElementById(id);
  const file = get("record"),
    key = get("public-key"),
    status = get("verdict"),
    fields = get("fields");
  let bundle,
    worker,
    generation = 0;
  function load() {
    if (!bundle)
      bundle = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "assets/verifier.js";
        script.onload = () => resolve(window.contactBundle);
        script.onerror = reject;
        document.head.append(script);
      });
    return bundle;
  }
  function clear() {
    generation++;
    worker?.terminate();
    status.textContent = "";
    fields.replaceChildren();
  }
  for (const input of [file, key]) input.addEventListener("input", clear);
  function row(label, text) {
    const item = document.createElement("div");
    const dt = document.createElement("dt"),
      dd = document.createElement("dd");
    dt.textContent = label;
    dd.textContent = text;
    item.append(dt, dd);
    fields.append(item);
  }
  async function check(example, benchmark = false) {
    clear();
    const current = generation;
    const clicked = performance.now();
    status.textContent = "Checking locally…";
    const fail = () => {
      if (current === generation) status.textContent = "Verification unavailable. Use the native CLI.";
    };
    try {
      const data = await load();
      if (current !== generation) return;
      let bytes, publicKey;
      if (example) {
        key.value = "";
        file.value = "";
        publicKey = example === "other" ? data.otherPublicKey : data.publicKey;
        const record = JSON.parse(example === "expired" ? data.expired : data.valid);
        if (example === "changed") record.sequence++;
        bytes = new TextEncoder().encode(JSON.stringify(record));
        row("Synthetic example", get(example + "-sample").textContent);
        row("Sample clock", "20 Dec 2026 · 12:00 UTC");
      } else {
        const selected = file.files[0];
        publicKey = key.value.trim();
        if (
          !selected ||
          !selected.name.toLowerCase().endsWith(".zcontact") ||
          !selected.size ||
          selected.size > 18000 ||
          !/^[0-9a-f]{80}$/.test(publicKey)
        ) {
          status.textContent =
            "Choose a public .zcontact file of 1–18,000 bytes and supply an 80-character lowercase hex public key.";
          return;
        }
        bytes = new Uint8Array(await selected.arrayBuffer());
        if (current !== generation) return;
      }
      const url = URL.createObjectURL(
        new Blob(["(", verifyPublicRecord.toString(), ")()"], { type: "text/javascript" }),
      );
      try {
        worker = new Worker(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      worker.onerror = fail;
      worker.onmessage = ({ data: { result, fingerprint, wasmMs, initMs, sizes, samples } }) => {
        if (current !== generation) return;
        worker.terminate();
        if (result === -1) return fail();
        row("Public key fingerprint", fingerprint.match(/.{8}/g).join(" "));
        status.textContent = [
          "Rejected. Check the file, network and address encoding.",
          "Signature verified — wallet trust has not been evaluated",
          "Update rejected — signing key mismatch. The fingerprint does not match this file.",
          "Invalid signature. The signed data or signature changed.",
        ][result];
        const elapsed = (ms) => (ms === 0 ? "Below timer resolution" : ms.toFixed(2) + " ms");
        if (samples)
          row(
            "Measured locally on this device · 30 warm WASM checks · 5 warmups",
            "Median " + elapsed((samples[14] + samples[15]) / 2) + " · p95 " + elapsed(samples[28]),
          );
        row("WASM compile and instantiate", elapsed(initMs));
        row("WASM record verification", elapsed(wasmMs));
        if (samples) {
          row("WASM binary", sizes[0].toLocaleString() + " bytes");
          row("WASM linear memory after verification", sizes[1].toLocaleString() + " bytes");
          row("Signed record in benchmark", sizes[2].toLocaleString() + " bytes");
        }
        requestAnimationFrame(() => {
          if (current === generation) row("Click to result frame", elapsed(performance.now() - clicked));
        });
        for (const label of [
          "Independently trusted key",
          "Wallet network and saved address",
          "Sequence against wallet history",
          "Shielded payment policy",
          "Wallet update eligibility",
          "Payment authorization",
        ])
          row(label, "Not evaluated");
        if (result !== 1) return;
        row("Signature", "Valid under the supplied public key");
        const record = JSON.parse(new TextDecoder().decode(bytes));
        const now = example ? 1797768000 : Math.floor(Date.now() / 1000);
        const time = (value) =>
          value > 8640000000000 ? String(value) + " Unix seconds" : new Date(value * 1000).toISOString();
        if (now >= record.expiresAt) status.textContent = "Update rejected — expired";
        else if (now < record.issuedAt) status.textContent = "Update rejected — not yet valid";
        row(
          "Time check",
          now >= record.expiresAt
            ? "Expired · reject"
            : now < record.issuedAt
              ? "Not yet valid · reject"
              : "Within signed window",
        );
        row("Contact", record.name + ".zec · " + (record.network === "test" ? "Testnet" : "Mainnet"));
        row("Previous address", record.previous);
        row("Proposed address", record.destination);
        row("Sequence", String(record.sequence));
        row("Issued", time(record.issuedAt));
        row("Expires", time(record.expiresAt));
      };
      worker.postMessage({ wasm: data.wasm, bytes, key: publicKey, benchmark });
    } catch {
      fail();
    }
  }
  get("benchmark").onclick = () => check("valid", true);
  get("check").onclick = () => check();
  for (const button of document.querySelectorAll("[data-sample]")) button.onclick = () => check(button.dataset.sample);
  get("clear").onclick = () => {
    clear();
    key.value = "";
    file.value = "";
  };
})();
