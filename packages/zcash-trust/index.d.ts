export const NOT_EVALUATED: "NOT_EVALUATED";
export type Check = boolean | typeof NOT_EVALUATED;
export type Consumer = "contact-update" | "device-access";
export type Network = "test" | "main";
export type DeviceScope = {
  domain: string;
  purpose: "device-access";
  network: Network;
  issuer: string;
  subject: string;
  audience: string;
  resource: string;
  action: string;
};
export type DevicePayload = DeviceScope & {
  version: 1;
  algorithm: "ES256" | "bonsai";
  keyId: string;
  sequence: number;
  issuedAt: number;
  expiresAt: number;
};
export type ContactRecord = {
  version: 1;
  recordType: "address-update";
  algorithm: "bonsai";
  revision: "0.4.0";
  network: Network;
  name: string;
  previous: string;
  destination: string;
  keyId: string;
  sequence: number;
  issuedAt: number;
  expiresAt: number;
  signature: string;
};
export type Verification = {
  signatureValid: Check;
  keyTrusted: Check;
  domainValid: Check;
  purposeValid: Check;
  networkValid: Check;
  contextValid: Check;
  timeValid: Check;
  replayValid: Check;
  policyCompatible: Check;
  decision: "ALLOW" | "REVIEW" | "BLOCK";
  reasonCodes: string[];
};
export interface ReplayStore {
  consume(scope: string, sequence: number): boolean | Promise<boolean>;
}
export type BonsaiVerifier = (
  text: string,
  publicKey: string,
) => { code: 0 | 2 | 3 } | { code: 1; record: ContactRecord };
export interface ContactPolicy {
  kind: "contact-update";
  now: number;
  bonsai: BonsaiVerifier;
  publicKey: string;
  keyId: string;
  network: Network;
  name: string;
  previous: string;
  destination: string;
  sequenceFloor: number;
}
export type DevicePolicy = {
  kind: "device-access";
  now: number;
  expected: DeviceScope;
  replayStore: ReplayStore;
  revokedKeyIds?: readonly string[];
} & (
  | { algorithm?: "ES256"; key: { kty: "EC"; crv: "P-256"; x: string; y: string } }
  | { algorithm: "bonsai"; key: string; bonsaiDevice: BonsaiDeviceVerifier }
);
export type BonsaiDeviceVerifier = (canonicalPayload: string, signatureHex: string, publicKeyHex: string) => boolean;
export function createBonsaiDeviceVerifier(binary: ArrayBuffer | Uint8Array): Promise<BonsaiDeviceVerifier>;
export function createCanonicalAttestation(payload: DevicePayload): string;
export function createBonsaiVerifier(binary: ArrayBuffer | Uint8Array): Promise<BonsaiVerifier>;
export function createMemoryReplayStore(): ReplayStore;
export function evaluateTrust(
  kind: Consumer,
  checks: Partial<Omit<Verification, "decision" | "reasonCodes">>,
  reasonCodes?: string[],
): Verification;
export function verifyAttestation(raw: string, policy: ContactPolicy | DevicePolicy): Promise<Verification>;
