import { contactPublicKeyFromQr } from "./contactKeyQr";

it("accepts only a public key in the exact versioned envelope", () => {
  const key = "ab".repeat(40);
  const envelope = "zingo-contact-key:v1:bonsai:0.4.0:";
  expect(contactPublicKeyFromQr(envelope + key)).toBe(key);
  for (const invalid of [
    key,
    envelope + key + "\n",
    envelope + key + ":fingerprint",
    envelope + "01".repeat(60),
    envelope.replace(":v1:", ":v2:") + key,
    envelope.replace("0.4.0", "0.5.0") + key,
  ]) {
    expect(contactPublicKeyFromQr(invalid)).toBeUndefined();
  }
});
