// List and revoke shares via copyparty's existing endpoints:
// GET /?shares&j=1 returns JSON (see tx_shares), and revoke uses
// POST /?eshare=rm&skey=<key> (see handle_eshare in handle_post).

export interface Share {
  k: string;
  perms: string;
  un: string;
  t0: number;
  t1: number;
  vps: string[];
}

export function permsLabel(perms: string): string {
  const names: Record<string, string> = { r: "read", w: "write", m: "move", d: "delete", g: "get" };
  const out = [...perms].map((c) => names[c]).filter(Boolean);
  return out.length ? out.join(", ") : perms;
}

export async function listShares(signal?: AbortSignal): Promise<Share[]> {
  const res = await fetch("/?shares&j=1", { signal });
  if (!res.ok) throw new Error("Cannot list shares");
  const data = (await res.json()) as { shares?: Share[] };
  return data.shares ?? [];
}

export async function revokeShare(key: string): Promise<void> {
  const res = await fetch(`/?eshare=rm&skey=${encodeURIComponent(key)}`, { method: "POST" });
  if (!res.ok) throw new Error("Cannot revoke share");
}
