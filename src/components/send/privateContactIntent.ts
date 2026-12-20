import { ServerChainNameEnum, ToAddrClass } from "../appstate";
import { extractZnsName } from "../../utils/zns";
import { recipientsToSendManyJSON } from "./components/getSendManyJSON";
import SendManyJsonType from "./components/SendManyJSONType";

export const PRIVATE_CONTACT_DRY_RUN = "private-contact-dry-run";

type NamedOutput = SendManyJsonType & { name?: string };

export type PrivateContactIntent = {
  chain: ServerChainNameEnum;
  token: string;
  outputs: NamedOutput[];
};

export type PrivateContactStatus = {
  kind: string;
  previous?: string;
  current?: string;
  syncedAt?: number;
  verifiedAt?: number;
  lastSuccess?: number;
  verificationMethod?: "verified" | "signed-accepted";
  history?: {
    at: number;
    kind: "verified" | "signed-accepted" | "observed" | "missing" | "expired";
    address?: string;
  }[];
  fixture?: boolean;
  revision?: number;
  enrolled?: boolean;
  fingerprint?: string;
  sequence?: number;
  shieldedOnly?: boolean;
};

export type PrivateContactReview =
  | { ok: true; token: string; fee: number; pools?: string[]; testnetPreview?: boolean }
  | { ok: false; status: PrivateContactStatus; name?: string };

export function namedPaymentOutputs(rows: ToAddrClass[]): NamedOutput[] {
  return rows.flatMap((row) => {
    const name = row.znsAlias ? extractZnsName(row.znsAlias) : undefined;
    if (name === null) throw new Error("Invalid Zcash Name");
    return recipientsToSendManyJSON([row]).map((output) => ({ ...output, name }));
  });
}
