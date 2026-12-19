// Zcash Names Service (ZNS) — renderer-side client.
//
// The actual network call is made by the main process via the "zns:resolve"
// IPC handler (which uses the `zcashname-sdk` package). The renderer cannot
// do it directly because:
//   - the production CSP forbids `connect-src` to external hosts
//   - cross-origin fetch from `file://` is blocked by CORS
//   - MAS / Flatpak sandboxes grant network at the app level (main process)
//
import { ServerChainNameEnum } from "../components/appstate";
import { ipcRenderer } from "../electronBridge";

// Names must be [a-z0-9]{1,62} per the ZNS protocol.
const ZNS_NAME_RE = /^[a-z0-9]{1,62}$/;

// The suffix is ours, not the protocol's: a registration is the bare name
// and the rules forbid a dot inside it, so the registry never sees
// ".zcash" or ".zec" and cannot tell them apart. What the suffix decides
// here is whether the user means a name at all, rather than a mistyped
// address.
//
// Which is why this list stays closed. Accepting any suffix would turn a
// fumbled address, a domain or half an email into a silent lookup of
// whoever owns its first label, and hand back a real address to send to.
// These two earn their place by being in circulation — .zcash from
// zcashnames itself, .zec from Edge, which hands out names in that form —
// so someone typing one is asking for a name. Nothing else is.
const ZNS_ALIAS_RE = /^([a-z0-9]{1,62})\.(?:zcash|zec)$/i;

export type ZnsResolveResult =
  | { ok: true; address: string; syncedAt?: number; fixture?: boolean }
  | {
      ok: false;
      reason:
        | "not-found"
        | "network"
        | "unsupported-chain"
        | "invalid-name"
        | "waiting"
        | "disabled"
        | "stale"
        | "incomplete"
        | "expired";
    };

/** True if `s` looks like a ZNS alias (e.g. "alice.zcash" or "alice.zec"). */
export function isZnsAlias(s: string): boolean {
  return ZNS_ALIAS_RE.test(s.trim());
}

/** Strips the suffix; returns null if `s` is not a valid alias. */
export function extractZnsName(s: string): string | null {
  const m = s.trim().toLowerCase().match(ZNS_ALIAS_RE);
  return m ? m[1] : null;
}

/**
 * True when two strings name the same ZNS registration.
 *
 * The registry stores a bare label, so "pepe.zcash" and "pepe.zec" are one
 * name written two ways — and so are "Pepe.zcash" and "pepe.zcash". Comparing
 * the text as typed would file them as separate contacts that resolve to the
 * same address.
 */
export function isSameZnsAlias(a: string, b: string): boolean {
  const name = extractZnsName(a);
  return name !== null && name === extractZnsName(b);
}

/**
 * The label of a contact saved from a ZNS alias: the name the user gave it,
 * then the alias in parentheses, as in "Pepe (pepe.zec)".
 *
 * Written by the startup migration of contacts that stored the alias itself.
 * Contacts saved before `znsAlias` existed carry the name only here, and
 * `znsAliasInLabel` reads it back. Adding one that is already there changes
 * nothing.
 */
export function labelWithZnsAlias(label: string, alias: string): string {
  const trimmed = label.trim();
  const suffix = ` (${alias.trim().toLowerCase()})`;
  return trimmed.toLowerCase().endsWith(suffix.toLowerCase()) ? trimmed : `${trimmed}${suffix}`;
}

/**
 * The alias at the end of a label `labelWithZnsAlias` wrote, when the label
 * holds exactly one: "Pepe (pepe.zec)" gives "pepe.zec".
 */
export function znsAliasInLabel(label: string): string | null {
  const found = [...label.matchAll(/\(([a-z0-9]{1,62}\.(?:zcash|zec))\)/gi)];
  if (found.length !== 1 || !label.trim().endsWith(found[0][0])) return null;
  return found[0][1].toLowerCase();
}

/** Read the main process snapshot without scheduling any network work. */
export async function resolveZnsAlias(aliasOrName: string, chain: ServerChainNameEnum | ""): Promise<ZnsResolveResult> {
  const bare = aliasOrName.includes(".") ? extractZnsName(aliasOrName) : aliasOrName.trim().toLowerCase();
  if (!bare || !ZNS_NAME_RE.test(bare)) return { ok: false, reason: "invalid-name" };
  try {
    return await ipcRenderer.invoke("zns:resolve", bare, chain);
  } catch {
    return { ok: false, reason: "network" };
  }
}
