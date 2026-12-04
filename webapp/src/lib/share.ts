// Share creation via POST /?share (same endpoint the legacy UI uses).
// Body: {k, vp:[vpaths], pw, exp, perms}
// Answers 201 "created share: <url>" on success.

export interface ShareOpts {
  k: string;
  vps: string[];
  perms: string[];
  expMinutes: number;
  pw: string;
}

export async function createShare(opts: ShareOpts): Promise<string> {
  const res = await fetch("/?share", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "text/plain", Accept: "text/plain" },
    body: JSON.stringify({
      k: opts.k,
      vp: opts.vps,
      pw: opts.pw,
      exp: opts.expMinutes,
      perms: opts.perms,
    }),
  });
  const text = await res.text();
  if (res.status !== 201 || !text.startsWith("created share:")) {
    throw new Error(cleanError(text) || `HTTP ${res.status}`);
  }
  return text.slice("created share:".length).trim();
}

function cleanError(raw: string): string {
  return raw.replace(/<pre>/gi, "").replace(/<\/pre>/gi, "").replace(/URL:.*$/s, "").trim().slice(0, 300);
}

export function randomShareKey(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  const arr = new Uint8Array(10);
  crypto.getRandomValues(arr);
  return [...arr].map((b) => chars[b % chars.length]).join("");
}
