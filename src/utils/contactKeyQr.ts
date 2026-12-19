// Only a versioned public key is transported. Verify its fingerprint separately.
export function contactPublicKeyFromQr(text: string): string | undefined {
  const prefix = "zingo-contact-key:v1:bonsai:0.4.0:";
  if (!text.startsWith(prefix)) return undefined;
  const key = text.slice(prefix.length);
  if (key.length !== 80 || !/^[0-9a-f]{80}$/.test(key)) return undefined;
  return key;
}
