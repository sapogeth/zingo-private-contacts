const { createHash } = require("node:crypto");

// Recognizable synthetic payloads. No keys or wallet are derived.
function testReceiver(byte) {
  const payload = Buffer.concat([Buffer.from([0x1d, 0x25]), Buffer.alloc(20, byte)]);
  const sha = (bytes) => createHash("sha256").update(bytes).digest();
  const checked = Buffer.concat([payload, sha(sha(payload)).subarray(0, 4)]);
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let value = BigInt(`0x${checked.toString("hex")}`);
  let address = "";
  while (value) {
    address = alphabet[Number(value % 58n)] + address;
    value /= 58n;
  }
  return address;
}

const [A, B, C] = [1, 2, 3].map(testReceiver);
const expiry = "4102444800"; // 2100-01-01 UTC
function rows(alice = A) {
  return [
    { name: "alice", address: alice, expires_at: expiry },
    { name: "bob", address: C, expires_at: expiry },
  ];
}

function rpcReply(items, total = items.length, offset = 0) {
  return { jsonrpc: "2.0", id: 1, result: { items, total, limit: 500, offset } };
}

module.exports = { A, B, C, expiry, rows, rpcReply, testReceiver };
