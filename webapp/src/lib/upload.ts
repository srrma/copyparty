// Copyparty chunked/resumable upload.
//
// Protocol (see copyparty/web/up2k.js + copyparty/up2k.py):
//   1. SHA-512 each chunk (first 33 bytes -> urlsafe base64).
//   2. POST JSON {name,size,lmod,life,hash} -> {purl,name,wark,hash:[missing]}.
//   3. POST each missing chunk as octet-stream with X-Up2k-Hash / Wark.
//   4. POST the JSON again to verify; server may rename the file.
// Dedup and resume come from the missing-hash list: chunks the
// server already has are never re-sent.

export interface UploadProgress {
  status: "hashing" | "handshake" | "uploading" | "verifying" | "done" | "error";
  loaded: number;
  total: number;
  message?: string;
}

export interface UploadResult {
  purl: string;
  name: string;
}

export function getChunksize(filesize: number): number {
  let chunksize = 1024 * 1024;
  let stepsize = 512 * 1024;
  for (;;) {
    for (let mul = 1; mul <= 2; mul++) {
      const nchunks = Math.ceil(filesize / chunksize);
      if (nchunks <= 256 || (chunksize >= 32 * 1024 * 1024 && nchunks <= 4096)) return chunksize;
      chunksize += stepsize;
      stepsize *= mul;
    }
  }
}

function b64url(digest: ArrayBuffer): string {
  const bytes = new Uint8Array(digest).subarray(0, 33);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hashChunk(buf: ArrayBuffer): Promise<string> {
  if (!crypto?.subtle) throw new Error("Web Crypto unavailable (needs HTTPS or localhost)");
  const digest = await crypto.subtle.digest("SHA-512", buf);
  return b64url(digest);
}

interface HandshakeResponse {
  purl?: string;
  name?: string;
  wark?: string;
  hash?: string[];
  error?: string;
}

async function handshake(
  dirPath: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<HandshakeResponse> {
  const res = await fetch(dirPath, {
    method: "POST",
    signal,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data: HandshakeResponse = {};
  try {
    data = JSON.parse(text) as HandshakeResponse;
  } catch {
    throw new Error(text.slice(0, 200) || `HTTP ${res.status}`);
  }
  if (!res.ok) throw new Error(data.error || text.slice(0, 200) || `HTTP ${res.status}`);
  return data;
}

export async function uploadFile(
  dirPath: string,
  file: File,
  opts: { onProgress?: (p: UploadProgress) => void; signal?: AbortSignal } = {},
): Promise<UploadResult> {
  const { onProgress, signal } = opts;
  const report = (p: UploadProgress) => {
    if (signal?.aborted) throw new DOMException("aborted", "AbortError");
    onProgress?.(p);
  };

  const size = file.size;
  const chunksize = getChunksize(size);
  const nchunks = size > 0 ? Math.ceil(size / chunksize) : 0;

  report({ status: "hashing", loaded: 0, total: size, message: `hashing ${nchunks} chunks…` });
  const hashes: string[] = [];
  for (let i = 0; i < nchunks; i++) {
    const slice = file.slice(i * chunksize, Math.min((i + 1) * chunksize, size));
    hashes.push(await hashChunk(await slice.arrayBuffer()));
    report({ status: "hashing", loaded: Math.min((i + 1) * chunksize, size), total: size });
  }

  const body = {
    name: file.name,
    size,
    lmod: Math.floor(file.lastModified / 1000) || Math.floor(Date.now() / 1000),
    life: 0,
    hash: hashes,
    replace: true as boolean,
  };

  report({ status: "handshake", loaded: 0, total: size, message: "handshake…" });
  const hs1 = await handshake(dirPath, body, signal);
  const wark = hs1.wark;
  if (!wark) throw new Error("handshake failed: no wark");
  const missing = hs1.hash ?? [];
  let finalName = hs1.name ?? file.name;
  let finalPurl = hs1.purl ?? dirPath;

  if (missing.length === 0) {
    report({ status: "done", loaded: size, total: size, message: "already on server" });
    return { purl: finalPurl, name: finalName };
  }

  let uploaded = 0;
  const missingIdx = missing
    .map((h) => hashes.indexOf(h))
    .filter((i) => i >= 0)
    .sort((a, b) => a - b);

  report({ status: "uploading", loaded: 0, total: size, message: `${missingIdx.length} chunks to send…` });
  for (const idx of missingIdx) {
    if (signal?.aborted) throw new DOMException("aborted", "AbortError");
    const start = idx * chunksize;
    const end = Math.min(start + chunksize, size);
    const chunk = file.slice(start, end);
    const res = await fetch(dirPath, {
      method: "POST",
      signal,
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/octet-stream",
        "X-Up2k-Hash": hashes[idx],
        "X-Up2k-Wark": wark,
      },
      body: chunk,
    });
    const text = await res.text();
    if (!res.ok || text.trim() !== "thank") {
      if (text.toLowerCase().includes("unknown wark")) throw new Error("unknown wark (server forgot the upload, retry)");
      throw new Error(text.slice(0, 200) || `chunk ${idx + 1} failed: HTTP ${res.status}`);
    }
    uploaded += end - start;
    report({ status: "uploading", loaded: uploaded, total: size, message: `chunk ${idx + 1}/${nchunks}` });
  }

  report({ status: "verifying", loaded: uploaded, total: size, message: "verifying…" });
  const hs2 = await handshake(dirPath, body, signal).catch(() => hs1);
  if (hs2.name) finalName = hs2.name;
  if (hs2.purl) finalPurl = hs2.purl;

  report({ status: "done", loaded: size, total: size });
  return { purl: finalPurl, name: finalName };
}

export async function mkdir(dirPath: string, name: string): Promise<void> {
  const form = new FormData();
  form.append("act", "mkdir");
  form.append("name", name);
  const res = await fetch(dirPath, {
    method: "POST",
    credentials: "same-origin",
    body: form,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text.slice(0, 200) || `HTTP ${res.status}`);
  }
}

export async function deleteItem(itemPath: string): Promise<void> {
  const res = await fetch(itemPath + "?delete", {
    method: "POST",
    credentials: "same-origin",
  });
  const text = await res.text();
  if (!res.ok) throw new Error(text.slice(0, 200) || `HTTP ${res.status}`);
}
