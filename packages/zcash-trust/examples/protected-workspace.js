"use strict";
const http = require("node:http");
const { once } = require("node:events");
const { verifyAttestation } = require("@stvor/zcash-trust");

async function startWorkspace(policy) {
  let reads = 0;
  const server = http.createServer(async (request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.setHeader("Cache-Control", "no-store");
    const send = (status, value) => {
      response.statusCode = status;
      response.end(JSON.stringify(value));
    };
    if (request.method !== "POST" || request.url !== "/workspace/demo") return send(404, { error: "unknown-resource" });
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > 18_000) {
          send(413, { error: "input-size" });
          return;
        }
        chunks.push(chunk);
      }
      const raw = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
      const result = await verifyAttestation(raw, policy);
      if (result.decision !== "ALLOW") return send(403, result);
      return send(200, {
        decision: "ALLOW",
        resource: "workspace:demo",
        data: ["sensor-demo-01"],
        readNumber: ++reads,
      });
    } catch {
      return send(403, { decision: "BLOCK", reasonCodes: ["request-unavailable"] });
    }
  });
  server.requestTimeout = 5000;
  await once(server.listen(0, "127.0.0.1"), "listening");
  return {
    url: `http://127.0.0.1:${server.address().port}/workspace/demo`,
    close: () => new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))),
  };
}
module.exports = { startWorkspace };
