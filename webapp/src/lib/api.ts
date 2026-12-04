export type LsKind = "folder" | "doc" | "image" | "video" | "audio" | "archive" | "code" | "other";

export interface LsEntry {
  name: string;
  href: string;
  sz: number;
  ext: string;
  dt: string;
  ts: number;
  isDir: boolean;
  tags: Record<string, string>;
}

export interface LsResult {
  dirs: LsEntry[];
  files: LsEntry[];
  acct: string;
  perms: string[];
  srvinf: string;
  logues: [string, string];
  readmes: [string, string];
}

interface RawEntry {
  name?: string | number;
  href?: string;
  sz?: number;
  ext?: string;
  dt?: string | number;
  ts?: number;
  tags?: Record<string, string>;
}

interface RawLs {
  dirs?: RawEntry[];
  files?: RawEntry[];
  acct?: string;
  perms?: string[];
  srvinf?: string;
  logues?: [string, string];
  readmes?: [string, string];
  cfg?: Record<string, unknown>;
}

function kindFor(name: string): LsKind {
  const lower = (name.split(".").pop() ?? "").toLowerCase();
  if (["jpg", "jpeg", "png", "gif", "webp", "svg", "heic", "avif"].includes(lower)) return "image";
  if (["mp4", "mkv", "mov", "webm", "avi"].includes(lower)) return "video";
  if (["mp3", "flac", "wav", "ogg", "m4a"].includes(lower)) return "audio";
  if (["zip", "tar", "gz", "bz2", "xz", "7z", "rar"].includes(lower)) return "archive";
  if (["md", "txt", "pdf", "doc", "docx"].includes(lower)) return "doc";
  if (["js", "ts", "tsx", "py", "json", "html", "css"].includes(lower)) return "code";
  return "other";
}

export function kindOf(entry: LsEntry): LsKind {
  if (entry.isDir) return "folder";
  return kindFor(entry.name);
}

export type PreviewKind = "image" | "video" | "audio" | "text" | "pdf";

const IMAGE_EXTS = ["jpg", "jpeg", "png", "gif", "webp", "svg", "heic", "avif", "bmp", "tif", "tiff"];
const VIDEO_EXTS = ["mp4", "mkv", "mov", "webm", "avi", "m4v"];
const AUDIO_EXTS = ["mp3", "flac", "wav", "ogg", "m4a", "aac", "opus"];
const TEXT_EXTS = ["txt", "md", "log", "csv", "tsv", "js", "ts", "tsx", "py", "json", "html", "css", "xml", "yml", "yaml", "toml", "sh", "rtf"];
const THUMB_EXTS = ["jpg", "jpeg", "png", "gif", "webp", "heic", "avif", "bmp", "tif", "tiff", "mp4", "mkv", "mov", "webm", "avi", "m4v"];

function extOf(name: string): string {
  return (name.split(".").pop() ?? "").toLowerCase();
}

export function previewKindOf(entry: LsEntry): PreviewKind | null {
  if (entry.isDir) return null;
  const ext = extOf(entry.name);
  if (IMAGE_EXTS.includes(ext)) return "image";
  if (VIDEO_EXTS.includes(ext)) return "video";
  if (AUDIO_EXTS.includes(ext)) return "audio";
  if (ext === "pdf") return "pdf";
  if (TEXT_EXTS.includes(ext)) return "text";
  return null;
}

export function canThumb(entry: LsEntry): boolean {
  if (entry.isDir) return false;
  return THUMB_EXTS.includes(extOf(entry.name));
}

export function thumbUrl(href: string): string {
  return href + (href.includes("?") ? "&" : "?") + "th=w";
}

function toEntry(raw: RawEntry, isDir: boolean): LsEntry | null {
  const href = typeof raw.href === "string" ? raw.href : "";
  const rawName = raw.name;
  let name = typeof rawName === "string" && rawName ? rawName : "";
  if (!name && href) name = href.replace(/\/$/, "").split("/").pop() ?? href;
  if (!name) return null;
  const ts = typeof raw.ts === "number" ? raw.ts : 0;
  let dt = typeof raw.dt === "string" ? raw.dt : "";
  // ?ls JSON omits dt by design; derive it from the epoch.
  if (!dt && ts > 0) dt = new Date(ts * 1000).toISOString().slice(0, 19).replace("T", " ");
  return {
    name,
    href: href || name + (isDir ? "/" : ""),
    sz: typeof raw.sz === "number" ? raw.sz : 0,
    ext: typeof raw.ext === "string" ? raw.ext : "",
    dt,
    ts,
    isDir: isDir || href.endsWith("/"),
    tags: raw.tags ?? {},
  };
}

export async function fetchLs(path: string, signal?: AbortSignal): Promise<LsResult> {
  const clean = path === "/" ? "/" : path.endsWith("/") ? path : path + "/";
  const res = await fetch(clean + "?ls", {
    signal,
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const ct = res.headers.get("content-type") ?? "";
  if (!ct.includes("application/json")) throw new Error("not json");
  const raw = (await res.json()) as RawLs;
  const dirs = (raw.dirs ?? []).map((e) => toEntry(e, true)).filter((e): e is LsEntry => e !== null);
  const files = (raw.files ?? []).map((e) => toEntry(e, false)).filter((e): e is LsEntry => e !== null);
  return {
    dirs,
    files,
    acct: raw.acct ?? "*",
    perms: raw.perms ?? [],
    srvinf: raw.srvinf ?? "",
    logues: raw.logues ?? ["", ""],
    readmes: raw.readmes ?? ["", ""],
  };
}

export function humansize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function splitPath(path: string): string[] {
  return path.split("/").map(decodeURIComponent).filter(Boolean);
}

export async function searchFiles(q: string, signal?: AbortSignal): Promise<LsEntry[]> {
  if (!q.trim()) return [];
  const res = await fetch("/?srch", {
    method: "POST",
    signal,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ q, n: 50 }),
  });
  const text = await res.text();
  let data: { hits?: Array<{ rp?: string; sz?: number; ts?: number }> } = {};
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(text.slice(0, 120) || `HTTP ${res.status}`);
  }
  if (!res.ok) throw new Error(text.slice(0, 120) || `HTTP ${res.status}`);
  return (data.hits ?? []).map((h) => {
    const rp = h.rp ?? "";
    const name = rp.split("/").pop() ?? rp;
    const ts = typeof h.ts === "number" ? h.ts : 0;
    return {
      name,
      href: rp,
      ext: "",
      sz: typeof h.sz === "number" ? h.sz : 0,
      ts,
      dt: ts > 0 ? new Date(ts * 1000).toISOString().slice(0, 19).replace("T", " ") : "",
      isDir: false,
      tags: {},
    };
  });
}
