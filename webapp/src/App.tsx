import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  ExternalLink,
  Folder,
  FileText,
  FileImage,
  FileVideo,
  FileAudio,
  FileArchive,
  FileCode,
  File,
  Home,
  Share2,
  LayoutGrid,
  List,
  Search,
  Trash2,
  Upload,
  MoreVertical,
  X,
  Moon,
  Sun,
  Check,
  Link2,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { cn } from "@/lib/utils";
import { canThumb, fetchLs, humansize, kindOf, previewKindOf, searchFiles, splitPath, thumbUrl, type LsEntry, type LsResult, type PreviewKind } from "@/lib/api";
import { deleteItem, mkdir as apiMkdir, uploadFile, type UploadProgress } from "@/lib/upload";
import { copyItem, moveItem, renameItem } from "@/lib/ops";
import { createShare, randomShareKey } from "@/lib/share";
import { login, logout } from "@/lib/auth";
import { listShares, revokeShare, permsLabel, type Share } from "@/lib/shares";

interface ActiveUpload {
  id: string;
  name: string;
  progress: UploadProgress;
  controller: AbortController;
}

const KIND_ICON: Record<string, typeof FileText> = {
  folder: Folder,
  doc: FileText,
  image: FileImage,
  video: FileVideo,
  audio: FileAudio,
  archive: FileArchive,
  code: FileCode,
  other: File,
};

const KIND_COLOR: Record<string, string> = {
  folder: "text-amber-500",
  doc: "text-blue-500",
  image: "text-emerald-500",
  video: "text-violet-500",
  audio: "text-rose-500",
  archive: "text-orange-500",
  code: "text-cyan-600",
  other: "text-muted-foreground",
};

function fmtDate(dt: string): string {
  if (!dt) return "-";
  const m = dt.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})/);
  if (m) return `${m[1]} ${m[2]}`;
  return dt;
}

function Thumb({ src, alt, className, fallback }: { src: string; alt: string; className?: string; fallback: React.ReactNode }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <>{fallback}</>;
  return <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(true)} className={className} />;
}

export default function App() {
  const [view, setView] = useState<"list" | "grid">("list");
  const [dark, setDark] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [path, setPath] = useState("/");
  const [data, setData] = useState<LsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploads, setUploads] = useState<ActiveUpload[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [showMkdir, setShowMkdir] = useState(false);
  const [mkdirName, setMkdirName] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [opError, setOpError] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<"name" | "size" | "modified">("name");
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameName, setRenameName] = useState("");
  const [picker, setPicker] = useState<{ mode: "move" | "copy"; target: string } | null>(null);
  const [pickerDirs, setPickerDirs] = useState<LsEntry[]>([]);
  const [searchHits, setSearchHits] = useState<LsEntry[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareKey, setShareKey] = useState("");
  const [sharePerms, setSharePerms] = useState({ read: true, write: false, get: true });
  const [shareExp, setShareExp] = useState("0");
  const [sharePw, setSharePw] = useState("");
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginU, setLoginU] = useState("");
  const [loginP, setLoginP] = useState("");
  const [loginErr, setLoginErr] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);
  const [sharesOpen, setSharesOpen] = useState(false);
  const [shares, setShares] = useState<Share[]>([]);
  const [sharesErr, setSharesErr] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [textBody, setTextBody] = useState<string | null>(null);
  const [textErr, setTextErr] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadsRef = useRef<ActiveUpload[]>([]);

  const load = useCallback(async (p: string, signal?: AbortSignal) => {
    setLoading(true);
    try {
      const res = await fetchLs(p, signal);
      setData(res);
      setError(null);
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setError(e instanceof Error ? e.message : "failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    load(path, ac.signal);
    return () => ac.abort();
  }, [path, load]);

  const isRoot = path === "/" || path === "";
  const entries: LsEntry[] = useMemo(() => {
    if (!data) return [];
    const base = [...data.dirs, ...data.files];
    const byName = (a: LsEntry, b: LsEntry) => a.name.localeCompare(b.name);
    return base.sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      if (sortKey === "size") return b.sz - a.sz;
      if (sortKey === "modified") return b.ts - a.ts;
      return byName(a, b);
    });
  }, [data, sortKey]);

  const localFiltered = useMemo(
    () => entries.filter((f) => f.name.toLowerCase().includes(query.toLowerCase())),
    [entries, query],
  );

  // Server-side search wins when it answers; otherwise the local filter.
  useEffect(() => {
    const q = query.trim();
    if (!q) { setSearchHits(null); return; }
    setSearching(true);
    const ac = new AbortController();
    const t = setTimeout(async () => {
      try {
        const hits = await searchFiles(q, ac.signal);
        setSearchHits(hits);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setSearchHits(null);
      } finally {
        if (!ac.signal.aborted) setSearching(false);
      }
    }, 400);
    return () => { clearTimeout(t); ac.abort(); };
  }, [query]);

  const filtered = searchHits ?? localFiltered;
  const inSearch = searchHits !== null;

  const crumbs = useMemo(() => splitPath(path), [path]);

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function open(entry: LsEntry) {
    if (!entry.isDir) return;
    const base = path.endsWith("/") ? path : path + "/";
    const next = base + encodeURIComponent(entry.name) + "/";
    setSelected(new Set());
    setPreviewId(null);
    setQuery("");
    setPath(next.replace("//", "/"));
  }

  function crumbTo(n: number) {
    setSelected(new Set());
    setPreviewId(null);
    setQuery("");
    setPath(n <= 0 ? "/" : "/" + crumbs.slice(0, n).join("/") + "/");
  }

  const perms = data?.perms ?? (error ? ["read", "write", "delete"] : []);
  const canWrite = perms.includes("write");
  const canDelete = perms.includes("delete");
  const canMove = perms.includes("move");

  // Context menu: row right-clicked (null = empty area), plus helpers
  const [ctxRow, setCtxRow] = useState<string | null>(null);
  const idOf = (f: LsEntry) => (inSearch ? f.href : f.name);
  const dlOf = (f: LsEntry) => (inSearch ? "/" + f.href : (path.endsWith("/") ? path : path + "/") + encodeURIComponent(f.name));
  const zipOf = (f: LsEntry) => dlOf(f) + "/?zip=crc";
  const selEntries: LsEntry[] = useMemo(() => {
    const byId = new Map(filtered.map((f) => [(inSearch ? f.href : f.name), f]));
    return [...selected].map((s) => byId.get(s)).filter((f): f is LsEntry => !!f);
  }, [selected, filtered, inSearch]);
  const ctxEntry = ctxRow ? selEntries.find((f) => idOf(f) === ctxRow) ?? null : null;

  function onListContextMenu(e: React.MouseEvent) {
    const rowEl = (e.target as HTMLElement).closest("[data-row]");
    const id = rowEl?.getAttribute("data-row") ?? null;
    if (id) {
      setSelected((s) => (s.has(id) ? s : new Set([id])));
      setCtxRow(id);
    } else {
      setCtxRow(null);
    }
  }

  // Preview modal: navigate within previewable files of the current list
  const previewable: LsEntry[] = useMemo(
    () => filtered.filter((f) => previewKindOf(f) !== null),
    [filtered],
  );
  const previewEntry = previewId ? (previewable.find((f) => idOf(f) === previewId) ?? null) : null;
  const previewKind: PreviewKind | null = previewEntry ? previewKindOf(previewEntry) : null;
  const previewIdx = previewEntry ? previewable.findIndex((f) => idOf(f) === previewId) : -1;

  function openPreview(entry: LsEntry) {
    if (previewKindOf(entry) === null) {
      window.open(dlOf(entry), "_blank", "noreferrer");
      return;
    }
    setTextBody(null);
    setTextErr(null);
    setPreviewId(idOf(entry));
  }

  function stepPreview(delta: number) {
    if (previewIdx < 0 || previewable.length < 2) return;
    const next = previewable[(previewIdx + delta + previewable.length) % previewable.length];
    setTextBody(null);
    setTextErr(null);
    setPreviewId(idOf(next));
  }

  const previewHref = previewEntry ? dlOf(previewEntry) : "";

  useEffect(() => {
    if (!previewId) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setPreviewId(null);
      else if (e.key === "ArrowLeft") stepPreview(-1);
      else if (e.key === "ArrowRight") stepPreview(1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (!previewEntry || previewKindOf(previewEntry) !== "text") return;
    let cancelled = false;
    fetch(previewHref, { credentials: "same-origin" })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.text();
      })
      .then((t) => { if (!cancelled) setTextBody(t.length > 100000 ? t.slice(0, 100000) + "\n\n… (truncated)" : t); })
      .catch((e) => { if (!cancelled) setTextErr(e instanceof Error ? e.message : "cannot load file"); });
    return () => { cancelled = true; };
  }, [previewId, previewEntry, previewHref]);

  function updateUpload(id: string, progress: UploadProgress) {
    setUploads((us) => us.map((u) => (u.id === id ? { ...u, progress } : u)));
    uploadsRef.current = uploadsRef.current.map((u) => (u.id === id ? { ...u, progress } : u));
  }

  async function runUploads(files: FileList | File[]) {
    const list = Array.from(files);
    if (!list.length) return;
    setOpError(null);
    for (const file of list) {
      const id = Date.now() + "-" + Math.random().toString(36).slice(2);
      const controller = new AbortController();
      const entry: ActiveUpload = {
        id,
        name: file.name,
        progress: { status: "hashing", loaded: 0, total: file.size },
        controller,
      };
      setUploads((us) => [...us, entry]);
      uploadsRef.current = [...uploadsRef.current, entry];
      try {
        const res = await uploadFile(path, file, {
          signal: controller.signal,
          onProgress: (p) => updateUpload(id, p),
        });
        updateUpload(id, { status: "done", loaded: res.name.length, total: file.size, message: res.name });
        setTimeout(() => {
          setUploads((us) => us.filter((u) => u.id !== id));
          uploadsRef.current = uploadsRef.current.filter((u) => u.id !== id);
        }, 4000);
        await load(path);
      } catch (e) {
        const msg = (e as Error).name === "AbortError" ? "cancelled" : e instanceof Error ? e.message : "failed";
        updateUpload(id, { status: "error", loaded: 0, total: file.size, message: msg });
        setTimeout(() => {
          setUploads((us) => us.filter((u) => u.id !== id));
          uploadsRef.current = uploadsRef.current.filter((u) => u.id !== id);
        }, 6000);
      }
    }
  }

  // target-folder picker for move/copy
  useEffect(() => {
    if (!picker) return;
    let cancelled = false;
    fetchLs(picker.target)
      .then((r) => { if (!cancelled) setPickerDirs(r.dirs); })
      .catch(() => { if (!cancelled) setPickerDirs([]); });
    return () => { cancelled = true; };
  }, [picker?.target, picker?.mode]);

  function srcOf(f: LsEntry) {
    return dlOf(f) + (f.isDir ? "/" : "");
  }

  function parentOf(f: LsEntry) {
    if (!inSearch) return path;
    const slash = f.href.lastIndexOf("/");
    return slash >= 0 ? "/" + f.href.slice(0, slash + 1) : "/";
  }

  async function doRename() {
    const name = renameName.trim();
    if (!name || selEntries.length !== 1) return;
    const entry = selEntries[0];
    try {
      await renameItem(srcOf(entry), name, parentOf(entry));
      setRenameOpen(false);
      setSelected(new Set());
      setOpError(null);
      if (inSearch) setQuery("");
      await load(path);
    } catch (e) {
      setOpError(e instanceof Error ? e.message : "rename failed");
    }
  }

  async function doPickerAct() {
    if (!picker) return;
    try {
      for (const entry of selEntries) {
        const src = srcOf(entry);
        const dst = (picker.target.endsWith("/") ? picker.target : picker.target + "/") + entry.name;
        if (picker.mode === "move") await moveItem(src, dst);
        else await copyItem(src, dst);
      }
      setPicker(null);
      setSelected(new Set());
      setOpError(null);
      if (inSearch) setQuery("");
      await load(path);
    } catch (e) {
      setOpError(e instanceof Error ? e.message : "failed");
    }
  }

  function openShareDialog() {
    setShareKey(randomShareKey());
    setSharePerms({ read: true, write: false, get: true });
    setShareExp("0");
    setSharePw("");
    setShareUrl(null);
    setShareError(null);
    setShareOpen(true);
  }

  async function doShare() {
    const vps = selEntries.map((entry) => (inSearch ? "/" + entry.href : dlOf(entry)) + (entry.isDir ? "/" : ""));
    const perms = [
      ...(sharePerms.read ? ["read"] : []),
      ...(sharePerms.write ? ["write"] : []),
      ...(sharePerms.get ? ["get"] : []),
    ];
    if (!shareKey.trim() || perms.length === 0) return;
    setSharing(true);
    setShareError(null);
    try {
      const url = await createShare({
        k: shareKey.trim(),
        vps,
        perms,
        expMinutes: parseInt(shareExp, 10) || 0,
        pw: sharePw,
      });
      setShareUrl(url);
    } catch (e) {
      setShareError(e instanceof Error ? e.message : "failed");
    } finally {
      setSharing(false);
    }
  }

  async function openShares() {
    setSharesOpen(true);
    setSharesErr(null);
    try {
      setShares(await listShares());
    } catch (e) {
      setSharesErr(e instanceof Error ? e.message : "cannot load shares");
    }
  }

  async function doRevoke(key: string) {
    try {
      await revokeShare(key);
      setShares((s) => s.filter((x) => x.k !== key));
    } catch (e) {
      setSharesErr(e instanceof Error ? e.message : "cannot revoke share");
    }
  }

  async function doLogin() {
    if (!loginP) return;
    setLoggingIn(true);
    setLoginErr(null);
    try {
      await login(loginU.trim(), loginP);
      setLoginOpen(false);
      setLoginP("");
      await load(path);
    } catch (e) {
      setLoginErr(e instanceof Error ? e.message : "login failed");
    } finally {
      setLoggingIn(false);
    }
  }

  async function doLogout() {
    try {
      await logout();
      setLoginOpen(false);
      await load(path);
    } catch (e) {
      setOpError(e instanceof Error ? e.message : "logout failed");
    }
  }

  async function doMkdir() {
    const name = mkdirName.trim();
    if (!name) return;
    try {
      await apiMkdir(path, name);
      setShowMkdir(false);
      setMkdirName("");
      setOpError(null);
      await load(path);
    } catch (e) {
      setOpError(e instanceof Error ? e.message : "mkdir failed");
    }
  }

  async function doDelete() {
    try {
      for (const entry of selEntries) {
        await deleteItem(srcOf(entry));
      }
      setConfirmDelete(false);
      setSelected(new Set());
      setOpError(null);
      if (inSearch) setQuery("");
      await load(path);
    } catch (e) {
      setOpError(e instanceof Error ? e.message : "delete failed");
    }
  }

  return (
    <div className={dark ? "dark" : ""}>
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <header className="flex h-14 items-center gap-4 border-b px-4">
          <div className="flex items-center gap-2 w-56 shrink-0">
            <span className="font-semibold tracking-tight">copyparty</span>
          </div>

          <div className="relative flex-1 max-w-xl mx-auto">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search files"
              aria-label="Search files"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Escape") setQuery(""); }}
              className="pl-9 pr-9 rounded-full bg-muted/60 border-transparent focus-visible:bg-background"
            />
            {query && (
              <button
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                onClick={() => setQuery("")}
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {data?.acct && data.acct !== "*" && (
              <Button variant="ghost" size="sm" onClick={openShares}>Shares</Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              aria-label={data?.acct && data.acct !== "*" ? `Account ${data.acct}` : "Log in"}
              onClick={() => { setLoginErr(null); setLoginOpen(true); }}
              className="gap-1.5"
            >
              <User className="h-4 w-4" />
              {data?.acct && data.acct !== "*" ? data.acct : "Log in"}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Toggle theme"
              onClick={() => setDark((d) => !d)}
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </header>

        <div className="flex flex-1 min-h-0">
          <aside className="w-60 shrink-0 border-r p-3 hidden md:flex md:flex-col">
            <nav className="space-y-0.5" aria-label="Places">
              <button
                onClick={() => setPath("/")}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-left hover:bg-accent",
                  isRoot && "bg-primary/10 text-primary font-medium",
                )}
              >
                <Home className="h-4 w-4 shrink-0" />
                Home
              </button>
            </nav>

            {data && data.dirs.length > 0 && (
              <>
                <p className="px-3 pt-5 pb-1 text-xs font-medium text-muted-foreground">Folders</p>
                <div className="space-y-0.5">
                  {data.dirs.slice(0, 10).map((d) => (
                    <button
                      key={d.name}
                      onClick={() => { const base = path.endsWith("/") ? path : path + "/"; setQuery(""); setPath(base + encodeURIComponent(d.name) + "/"); }}
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent"
                    >
                      <Folder className="h-4 w-4 text-amber-500" />
                      <span className="truncate">{d.name}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
            {data?.srvinf && (
              <p className="mt-auto px-3 pt-6 text-xs text-muted-foreground">
                {data.srvinf.replace(/<[^>]+>/g, "").replace(/\/\/>/g, " ")}
              </p>
            )}
          </aside>

          <main
            className="flex-1 min-w-0 flex flex-col"
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files.length) runUploads(e.dataTransfer.files);
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) runUploads(e.target.files);
                e.target.value = "";
              }}
            />
            {dragOver && (
              <div className="fixed inset-0 z-40 flex items-center justify-center bg-primary/10 border-2 border-dashed border-primary pointer-events-none">
                <p className="rounded-full bg-background px-6 py-3 shadow-lg font-medium">Drop files to upload to {path}</p>
              </div>
            )}
            {opError && (
              <div className="mx-6 mt-4 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm">
                {opError}
              </div>
            )}
            {error && (
              <div className="mx-6 mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm">
                Cannot reach the server.
                <button className="ml-2 underline" onClick={() => load(path)}>Retry</button>
              </div>
            )}

            <div className="flex items-center gap-3 px-6 pt-4 pb-2 flex-wrap">
              <Button size="sm" disabled={!canWrite} onClick={() => fileInputRef.current?.click()}>
                <Upload className="h-4 w-4" /> Upload
              </Button>
              <Button size="sm" variant="outline" disabled={!canWrite} onClick={() => setShowMkdir(true)}>
                <Folder className="h-4 w-4" /> New folder
              </Button>
              {selected.size > 0 && (
                <>
                  <span className="text-sm text-muted-foreground inline-flex items-center gap-1">
                    <Check className="h-4 w-4" /> {selected.size} selected
                  </span>
                  {selected.size === 1 && (
                    <Button size="sm" variant="outline" disabled={!canMove} onClick={() => { if (selEntries[0]) setRenameName(selEntries[0].name); setRenameOpen(true); }}>
                      Rename
                    </Button>
                  )}
                  <Button size="sm" variant="outline" disabled={!canMove} onClick={() => setPicker({ mode: "move", target: "/" })}>
                    Move
                  </Button>
                  <Button size="sm" variant="outline" disabled={!canMove} onClick={() => setPicker({ mode: "copy", target: "/" })}>
                    Copy
                  </Button>
                  <Button size="sm" variant="outline" onClick={openShareDialog}>
                    <Share2 className="h-4 w-4" /> Share
                  </Button>
                  <Button size="sm" variant="destructive" disabled={!canDelete} onClick={() => setConfirmDelete(true)}>
                    <Trash2 className="h-4 w-4" /> Delete
                  </Button>
                </>
              )}
              <div className="ml-auto flex items-center gap-1">
                <div className="flex rounded-full border p-0.5">
                  <Button
                    variant={view === "list" ? "secondary" : "ghost"}
                    size="icon"
                    className="h-7 w-7 rounded-full"
                    onClick={() => setView("list")}
                    aria-label="List view"
                    aria-pressed={view === "list"}
                  >
                    <List className="h-4 w-4" />
                  </Button>
                  <Button
                    variant={view === "grid" ? "secondary" : "ghost"}
                    size="icon"
                    className="h-7 w-7 rounded-full"
                    onClick={() => setView("grid")}
                    aria-label="Grid view"
                    aria-pressed={view === "grid"}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </Button>
                </div>
                <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setSortKey((k) => (k === "name" ? "size" : k === "size" ? "modified" : "name"))} aria-label={`Sort by ${sortKey}. Activate to change sort order.`}>
                  {sortKey === "name" ? "Name" : sortKey === "size" ? "Size" : "Modified"} {sortKey === "name" ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                </Button>
              </div>
            </div>

            <div className="px-6 pb-2 flex items-center gap-1 text-sm">
              <button className="text-muted-foreground hover:underline" onClick={() => crumbTo(0)}>
                Home
              </button>
              {inSearch && <span className="text-muted-foreground ml-1">Search</span>}
              {!inSearch && crumbs.map((c, i) => (
                <span key={i} className="flex items-center gap-1">
                  <ChevronRight className="h-3 w-3 text-muted-foreground" />
                  <button
                    className={cn("hover:underline", i === crumbs.length - 1 ? "font-medium" : "text-muted-foreground")}
                    onClick={() => crumbTo(i + 1)}
                  >
                    {c}
                  </button>
                </span>
              ))}
              <span className="ml-2 text-muted-foreground">/ {filtered.length} items</span>
              {(loading || searching) ? <span className="ml-2 text-muted-foreground animate-pulse">loading…</span> : null}
              {data?.acct && data.acct !== "*" && (
                <span className="ml-auto text-xs text-muted-foreground">
                  {data.acct} · {data.perms.join(" ")}
                </span>
              )}
            </div>

            <ContextMenu>
            <ContextMenuTrigger asChild onContextMenu={onListContextMenu}>
            <div className="flex-1 overflow-auto px-6 pb-6">
              {view === "list" ? (
                <div className="rounded-lg border overflow-hidden">
                  <div className="grid grid-cols-[2rem_1fr_6rem_2rem] md:grid-cols-[2rem_1fr_12rem_6rem_2rem] items-center gap-2 border-b bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                    <Checkbox
                      checked={selected.size === 0 ? false : selected.size === filtered.length ? true : "indeterminate"}
                      onCheckedChange={() =>
                        setSelected(
                          selected.size === filtered.length ? new Set() : new Set(filtered.map((f) => f.name)),
                        )
                      }
                    />
                    <span>Name</span>
                    <span>Modified</span>
                    <span className="text-right">Size</span>
                    <span />
                  </div>
                  {filtered.map((f) => {
                    const kind = kindOf(f);
                    const Icon = KIND_ICON[kind] ?? File;
                    const id = inSearch ? f.href : f.name;
                    const isSel = selected.has(id);
                    const dlHref = inSearch ? "/" + f.href : (path.endsWith("/") ? path : path + "/") + encodeURIComponent(f.name);
                    return (
                      <div
                        key={id}
                        data-row={id}
                        tabIndex={0}
                        aria-label={`${f.name}${f.isDir ? ", folder" : `, ${kind}, ${humansize(f.sz)}`}`}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (f.isDir) open(f); else openPreview(f); } else if (e.key === " ") { e.preventDefault(); toggle(id); } }}
                        onDoubleClick={() => { if (!f.isDir) openPreview(f); }}
                        className={cn(
                          "grid grid-cols-[2rem_1fr_6rem_2rem] md:grid-cols-[2rem_1fr_12rem_6rem_2rem] items-center gap-2 px-3 py-2.5 border-b last:border-0 text-sm hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:bg-accent/60",
                          f.isDir && "cursor-pointer",
                          isSel && "bg-primary/10",
                        )}
                        onClick={(e) => { e.stopPropagation(); if (f.isDir) open(f); else toggle(id); }}
                      >
                        <span onClick={(e) => e.stopPropagation()} className="flex items-center p-2 -m-2">
                          <Checkbox checked={isSel} onCheckedChange={() => toggle(id)} />
                        </span>
                        <span className="flex items-center gap-3 min-w-0">
                          {canThumb(f) ? (
                            <Thumb src={thumbUrl(dlHref)} alt="" className="h-8 w-8 shrink-0 rounded object-cover" fallback={<Icon className={cn("h-5 w-5 shrink-0", KIND_COLOR[kind])} />} />
                          ) : (
                            <Icon className={cn("h-5 w-5 shrink-0", KIND_COLOR[kind])} />
                          )}
                          <span className="truncate font-medium">{f.name}</span>
                          {inSearch && f.href.includes("/") && (
                            <span className="truncate text-xs text-muted-foreground">/{f.href.slice(0, f.href.lastIndexOf("/"))}/</span>
                          )}
                        </span>
                        <span className="text-muted-foreground truncate hidden md:block">{fmtDate(f.dt)}</span>
                        <span className="text-muted-foreground text-right">{f.isDir ? "-" : humansize(f.sz)}</span>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-11 w-11 md:h-7 md:w-7" onClick={(e) => e.stopPropagation()} aria-label="File actions">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                              {previewKindOf(f) !== null && (
                                <DropdownMenuItem onClick={() => openPreview(f)}>Preview</DropdownMenuItem>
                              )}
                              <DropdownMenuItem asChild>
                                <a href={f.isDir ? zipOf(f) : dlHref} target="_blank" rel="noreferrer">
                                  {f.isDir ? "Download (ZIP)" : "Download"}
                                </a>
                              </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setSelected(new Set([id])); if (canMove) { setRenameName(f.name); setRenameOpen(true); } }} disabled={!canMove}>Rename</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setSelected(new Set([id])); setPicker({ mode: "move", target: "/" }); }} disabled={!canMove}>Move to…</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setSelected(new Set([id])); setPicker({ mode: "copy", target: "/" }); }} disabled={!canMove}>Copy to…</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setSelected(new Set([id])); openShareDialog(); }}>Share</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setSelected(new Set([id])); setConfirmDelete(true); }} disabled={!canDelete}>Delete</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    );
                  })}
                  {!loading && filtered.length === 0 && (
                    <p className="py-10 text-center text-sm text-muted-foreground">{inSearch ? "No results" : "This folder is empty."}</p>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                  {filtered.map((f) => {
                    const kind = kindOf(f);
                    const Icon = KIND_ICON[kind] ?? File;
                    const id = idOf(f);
                    return (
                      <div
                        key={id}
                        data-row={id}
                        tabIndex={0}
                        aria-label={`${f.name}${f.isDir ? ", folder" : `, ${kind}, ${humansize(f.sz)}`}`}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (f.isDir) open(f); else openPreview(f); } else if (e.key === " ") { e.preventDefault(); toggle(id); } }}
                        onDoubleClick={() => { if (!f.isDir) openPreview(f); }}
                        onClick={() => (f.isDir ? open(f) : toggle(id))}
                        className={cn(
                          "relative rounded-lg border p-3 hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          f.isDir && "cursor-pointer",
                          selected.has(id) && "bg-primary/10 border-primary/30",
                        )}
                      >
                        <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-muted/60">
                          {canThumb(f) ? (
                            <Thumb src={thumbUrl(dlOf(f))} alt="" className="h-full w-full object-cover" fallback={<Icon className={cn("h-10 w-10", KIND_COLOR[kind])} />} />
                          ) : (
                            <Icon className={cn("h-10 w-10", KIND_COLOR[kind])} />
                          )}
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="absolute right-2 top-2 h-8 w-8 bg-background/80" onClick={(e) => e.stopPropagation()} aria-label="File actions">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {previewKindOf(f) !== null && (
                              <DropdownMenuItem onClick={() => openPreview(f)}>Preview</DropdownMenuItem>
                            )}
                            <DropdownMenuItem asChild>
                              <a href={f.isDir ? zipOf(f) : dlOf(f)} target="_blank" rel="noreferrer">
                                {f.isDir ? "Download (ZIP)" : "Download"}
                              </a>
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setSelected(new Set([id])); if (canMove) { setRenameName(f.name); setRenameOpen(true); } }} disabled={!canMove}>Rename</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setSelected(new Set([id])); setPicker({ mode: "move", target: "/" }); }} disabled={!canMove}>Move to…</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setSelected(new Set([id])); setPicker({ mode: "copy", target: "/" }); }} disabled={!canMove}>Copy to…</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setSelected(new Set([id])); openShareDialog(); }}>Share</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setSelected(new Set([id])); setConfirmDelete(true); }} disabled={!canDelete}>Delete</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                        <p className="mt-2 truncate text-sm font-medium pr-8">{f.name}</p>
                        <p className="text-xs text-muted-foreground">{fmtDate(f.dt)}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            </ContextMenuTrigger>
            <ContextMenuContent>
              {ctxRow ? (
                <>
                  {selEntries.length === 1 && ctxEntry && (
                    <>
                      <ContextMenuItem onSelect={() => ctxEntry.isDir ? open(ctxEntry) : openPreview(ctxEntry)}>
                        {ctxEntry.isDir ? "Open" : previewKindOf(ctxEntry) !== null ? "Preview" : "Open"}
                      </ContextMenuItem>
                      <ContextMenuItem asChild>
                        <a href={ctxEntry.isDir ? zipOf(ctxEntry) : dlOf(ctxEntry)} target="_blank" rel="noreferrer">
                          {ctxEntry.isDir ? "Download (ZIP)" : "Download"}
                        </a>
                      </ContextMenuItem>
                      {!ctxEntry.isDir && (
                        <ContextMenuItem onSelect={() => navigator.clipboard.writeText(location.origin + dlOf(ctxEntry))}>Copy link</ContextMenuItem>
                      )}
                      <ContextMenuSeparator />
                    </>
                  )}
                  {canMove && selEntries.length === 1 && ctxEntry && (
                    <ContextMenuItem onSelect={() => { setRenameName(ctxEntry.name); setRenameOpen(true); }}>Rename</ContextMenuItem>
                  )}
                  {canMove && selEntries.length > 0 && (
                    <>
                      <ContextMenuItem onSelect={() => setPicker({ mode: "move", target: "/" })}>Move to…</ContextMenuItem>
                      <ContextMenuItem onSelect={() => setPicker({ mode: "copy", target: "/" })}>Copy to…</ContextMenuItem>
                    </>
                  )}
                  {selEntries.length > 0 && (
                    <ContextMenuItem onSelect={openShareDialog}>Share{selEntries.length > 1 ? ` (${selEntries.length})` : ""}</ContextMenuItem>
                  )}
                  {canDelete && selEntries.length > 0 && (
                    <>
                      <ContextMenuSeparator />
                      <ContextMenuItem onSelect={() => setConfirmDelete(true)}>Delete{selEntries.length > 1 ? ` (${selEntries.length})` : ""}</ContextMenuItem>
                    </>
                  )}
                </>
              ) : (
                <>
                  {canWrite && (
                    <>
                      <ContextMenuItem onSelect={() => fileInputRef.current?.click()}>Upload file</ContextMenuItem>
                      <ContextMenuItem onSelect={() => setShowMkdir(true)}>New folder</ContextMenuItem>
                      <ContextMenuSeparator />
                    </>
                  )}
                  <ContextMenuItem onSelect={() => load(path)}>Refresh</ContextMenuItem>
                  {selected.size > 0 && (
                    <ContextMenuItem onSelect={() => setSelected(new Set())}>Clear selection</ContextMenuItem>
                  )}
                  {filtered.length > 0 && (
                    <ContextMenuItem onSelect={() => setSelected(new Set(filtered.map(idOf)))}>Select all</ContextMenuItem>
                  )}
                  <ContextMenuSeparator />
                  <ContextMenuItem onSelect={() => setView("list")}>View as list{view === "list" ? " ✓" : ""}</ContextMenuItem>
                  <ContextMenuItem onSelect={() => setView("grid")}>View as grid{view === "grid" ? " ✓" : ""}</ContextMenuItem>
                </>
              )}
            </ContextMenuContent>
            </ContextMenu>

            {uploads.length > 0 && (
              <div className="border-t px-6 py-3 space-y-2 bg-muted/30">
                {uploads.map((u) => {
                  const pct = u.progress.total ? Math.round((u.progress.loaded / u.progress.total) * 100) : 0;
                  return (
                    <div key={u.id} className="flex items-center gap-3 text-sm">
                      <span className="w-44 truncate font-medium">{u.name}</span>
                      <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className={cn("h-full rounded-full", u.progress.status === "error" ? "bg-destructive" : "bg-primary")}
                          style={{ width: `${u.progress.status === "done" ? 100 : pct}%` }}
                        />
                      </div>
                      <span className="w-48 text-xs text-muted-foreground truncate">
                        {u.progress.status === "done" ? `Done${u.progress.message ? ": " + u.progress.message : ""}` : u.progress.status === "error" ? u.progress.message : `${u.progress.status} ${pct}%`}
                      </span>
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => u.controller.abort()} aria-label="Cancel upload">
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}

            {previewEntry && previewKind && (
              <div role="dialog" aria-modal="true" aria-label={previewEntry ? `Preview ${previewEntry.name}` : "Preview"} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setPreviewId(null)}>
                <div className="flex max-h-full w-[min(92vw,58rem)] flex-col rounded-lg bg-background shadow-xl" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-2 border-b px-4 py-3">
                    <p className="min-w-0 flex-1 truncate font-medium">{previewEntry.name}</p>
                    <span className="shrink-0 text-xs text-muted-foreground">{humansize(previewEntry.sz)} · {fmtDate(previewEntry.dt)}</span>
                    <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" asChild>
                      <a href={dlOf(previewEntry)} target="_blank" rel="noreferrer" aria-label="Download"><Download className="h-4 w-4" /></a>
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" asChild>
                      <a href={dlOf(previewEntry)} target="_blank" rel="noreferrer" aria-label="Open raw file"><ExternalLink className="h-4 w-4" /></a>
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => navigator.clipboard.writeText(location.origin + dlOf(previewEntry))} aria-label="Copy link">
                      <Link2 className="h-4 w-4" />
                    </Button>
                    <Button autoFocus variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => setPreviewId(null)} aria-label="Close preview">
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-4">
                    {previewKind === "image" && (
                      <img src={dlOf(previewEntry)} alt={previewEntry.name} className="max-h-[65vh] max-w-full rounded object-contain" />
                    )}
                    {previewKind === "video" && (
                      <video src={dlOf(previewEntry)} controls autoPlay className="max-h-[65vh] w-full rounded bg-black" />
                    )}
                    {previewKind === "audio" && (
                      <div className="flex w-full max-w-md flex-col items-center gap-4 py-8">
                        <FileAudio className="h-12 w-12 text-muted-foreground" />
                        <audio src={dlOf(previewEntry)} controls autoPlay className="w-full" />
                      </div>
                    )}
                    {previewKind === "pdf" && (
                      <iframe src={dlOf(previewEntry)} title={previewEntry.name} className="h-[65vh] w-full rounded border" />
                    )}
                    {previewKind === "text" && (
                      <div className="max-h-[65vh] w-full overflow-auto rounded-lg border bg-muted/40 p-4">
                        {textErr ? (
                          <p className="text-sm text-destructive">{textErr}</p>
                        ) : textBody === null ? (
                          <p className="text-sm text-muted-foreground animate-pulse">loading…</p>
                        ) : (
                          <pre className="whitespace-pre-wrap break-all font-mono text-xs leading-relaxed">{textBody}</pre>
                        )}
                      </div>
                    )}
                  </div>
                  {previewable.length > 1 && (
                    <div className="flex items-center justify-between border-t px-4 py-2">
                      <Button variant="ghost" size="sm" onClick={() => stepPreview(-1)} aria-label="Previous file">
                        <ChevronLeft className="h-4 w-4" /> Previous
                      </Button>
                      <span className="text-xs text-muted-foreground">{previewIdx + 1} / {previewable.length}</span>
                      <Button variant="ghost" size="sm" onClick={() => stepPreview(1)} aria-label="Next file">
                        Next <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {sharesOpen && (
              <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setSharesOpen(false)} onKeyDown={(e) => e.key === "Escape" && setSharesOpen(false)} tabIndex={-1}>
                <div className="w-[26rem] rounded-lg bg-background p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
                  <p className="font-medium">Your shares</p>
                  {sharesErr && <p className="mt-2 text-sm text-destructive">{sharesErr}</p>}
                  {!sharesErr && shares.length === 0 && <p className="mt-2 text-sm text-muted-foreground">No shares yet</p>}
                  <div className="mt-3 max-h-72 overflow-auto space-y-3">
                    {shares.map((s) => (
                      <div key={s.k}>
                        <p className="text-sm font-mono">{s.k}</p>
                        <p className="text-xs text-muted-foreground">
                          {permsLabel(s.perms)} · expires {s.t1 ? new Date(s.t1 * 1000).toISOString().slice(0, 10) : "never"}
                        </p>
                        {s.vps.map((vp) => (
                          <p key={vp} className="truncate text-xs text-muted-foreground font-mono">{vp}</p>
                        ))}
                        <div className="mt-1 flex gap-2">
                          <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(location.origin + "/shr/" + s.k + "/")}>Copy link</Button>
                          <Button variant="outline" size="sm" className="text-destructive" onClick={() => doRevoke(s.k)}>Revoke</Button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 flex justify-end">
                    <Button size="sm" onClick={() => setSharesOpen(false)}>Done</Button>
                  </div>
                </div>
              </div>
            )}

            {loginOpen && (
              <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setLoginOpen(false)} onKeyDown={(e) => e.key === "Escape" && setLoginOpen(false)} tabIndex={-1}>
                <div className="w-80 rounded-lg bg-background p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
                  {data?.acct && data.acct !== "*" ? (
                    <>
                      <p className="font-medium">Signed in as {data.acct}</p>
                      <p className="mt-1 text-sm text-muted-foreground">Permissions: {data.perms.join(", ") || "none"}</p>
                      <div className="mt-4 flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => setLoginOpen(false)}>Close</Button>
                        <Button size="sm" onClick={doLogout}>Log out</Button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="font-medium">Log in</p>
                      <label className="mt-3 block text-sm text-muted-foreground">Username
                        <Input autoFocus value={loginU} onChange={(e) => setLoginU(e.target.value)} className="mt-1" />
                      </label>
                      <label className="mt-3 block text-sm text-muted-foreground">Password
                        <Input type="password" value={loginP} onChange={(e) => setLoginP(e.target.value)} onKeyDown={(e) => e.key === "Enter" && doLogin()} className="mt-1" />
                      </label>
                      {loginErr && <p className="mt-2 text-sm text-destructive">{loginErr}</p>}
                      <div className="mt-4 flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => setLoginOpen(false)}>Cancel</Button>
                        <Button size="sm" disabled={loggingIn || !loginP} onClick={doLogin}>Log in</Button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {showMkdir && (
              <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setShowMkdir(false)} onKeyDown={(e) => e.key === "Escape" && setShowMkdir(false)} tabIndex={-1}>
                <div className="w-80 rounded-lg bg-background p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
                  <p className="font-medium mb-3">New folder in {path}</p>
                  <Input autoFocus value={mkdirName} onChange={(e) => setMkdirName(e.target.value)} placeholder="Folder name" onKeyDown={(e) => e.key === "Enter" && doMkdir()} />
                  <div className="mt-4 flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => setShowMkdir(false)}>Cancel</Button>
                    <Button size="sm" onClick={doMkdir} disabled={!mkdirName.trim()}>Create</Button>
                  </div>
                </div>
              </div>
            )}

            {shareOpen && (
              <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setShareOpen(false)} onKeyDown={(e) => e.key === "Escape" && setShareOpen(false)} tabIndex={-1}>
                <div className="w-96 rounded-lg bg-background p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
                  <p className="font-medium">Share {selected.size} item{selected.size === 1 ? "" : "s"}</p>
                  {shareUrl ? (
                    <>
                      <Input readOnly value={shareUrl} className="mt-3 font-mono text-xs" />
                      {shareError && <p className="mt-2 text-sm text-destructive">{shareError}</p>}
                      <div className="mt-4 flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(shareUrl); }}>Copy link</Button>
                        <Button size="sm" onClick={() => setShareOpen(false)}>Done</Button>
                      </div>
                    </>
                  ) : (
                    <>
                      <label className="mt-3 block text-sm text-muted-foreground">Share key <span className="text-muted-foreground/70">(letters, digits, - _)</span></label>
                      <Input value={shareKey} onChange={(e) => setShareKey(e.target.value)} className="mt-1 font-mono" />
                      <div className="mt-3 flex items-center gap-4 text-sm">
                        <label className="flex items-center gap-1.5"><Checkbox checked={sharePerms.read} onCheckedChange={(v) => setSharePerms({ ...sharePerms, read: !!v })} /> Read</label>
                        <label className="flex items-center gap-1.5"><Checkbox checked={sharePerms.write} onCheckedChange={(v) => setSharePerms({ ...sharePerms, write: !!v })} /> Write</label>
                        <label className="flex items-center gap-1.5"><Checkbox checked={sharePerms.get} onCheckedChange={(v) => setSharePerms({ ...sharePerms, get: !!v })} /> Get</label>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <label className="block text-sm text-muted-foreground">Expires in (minutes, 0 = never)<Input value={shareExp} onChange={(e) => setShareExp(e.target.value)} className="mt-1" /></label>
                        <label className="block text-sm text-muted-foreground">Password (optional)<Input value={sharePw} onChange={(e) => setSharePw(e.target.value)} className="mt-1" /></label>
                      </div>
                      {shareError && <p className="mt-2 text-sm text-destructive">{shareError}</p>}
                      <div className="mt-4 flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => setShareOpen(false)}>Cancel</Button>
                        <Button size="sm" disabled={sharing || !shareKey.trim() || (!sharePerms.read && !sharePerms.write && !sharePerms.get)} onClick={doShare}>Create share</Button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
            {renameOpen && (
              <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setRenameOpen(false)} onKeyDown={(e) => e.key === "Escape" && setRenameOpen(false)} tabIndex={-1}>
                <div className="w-96 rounded-lg bg-background p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
                  <p className="font-medium">Rename</p>
                  <Input autoFocus value={renameName} onChange={(e) => setRenameName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && doRename()} className="mt-3" />
                  <div className="mt-4 flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => setRenameOpen(false)}>Cancel</Button>
                    <Button size="sm" disabled={!renameName.trim()} onClick={doRename}>Save</Button>
                  </div>
                </div>
              </div>
            )}

            {picker && (
              <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setPicker(null)} onKeyDown={(e) => e.key === "Escape" && setPicker(null)} tabIndex={-1}>
                <div className="w-96 rounded-lg bg-background p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
                  <p className="font-medium">{picker.mode === "move" ? "Move" : "Copy"} to…</p>
                  <p className="mt-1 text-sm text-muted-foreground">in <span className="font-mono">{picker.target}</span></p>
                  <div className="mt-3 max-h-48 overflow-auto rounded-lg bg-muted/50 p-1">
                    {picker.target !== "/" && picker.target !== "" && (
                      <button className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-background" onClick={() => setPicker({ ...picker, target: picker.target.replace(/[^/]+\/?$/, "") || "/" })}>
                        <Folder className="h-4 w-4" /> ..
                      </button>
                    )}
                    {pickerDirs.map((d) => (
                      <button key={d.name} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-background" onClick={() => setPicker({ ...picker, target: picker.target.endsWith("/") ? picker.target + d.name + "/" : picker.target + "/" + d.name + "/" })}>
                        <Folder className="h-4 w-4" /> {d.name}
                      </button>
                    ))}
                    {pickerDirs.length === 0 && <p className="px-2 py-1.5 text-sm text-muted-foreground">No folders here</p>}
                  </div>
                  <div className="mt-4 flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => setPicker(null)}>Cancel</Button>
                    <Button size="sm" onClick={doPickerAct}>{picker.mode === "move" ? "Move here" : "Copy here"}</Button>
                  </div>
                </div>
              </div>
            )}
            {confirmDelete && (
              <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setConfirmDelete(false)} onKeyDown={(e) => e.key === "Escape" && setConfirmDelete(false)} tabIndex={-1}>
                <div className="w-96 rounded-lg bg-background p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
                  <p className="font-medium">Delete {selected.size} item{selected.size === 1 ? "" : "s"}?</p>
                  <p className="mt-1 text-sm text-muted-foreground">This cannot be undone. Copyparty keeps no trash bin.</p>
                  <ul className="mt-3 max-h-32 overflow-auto rounded-xl bg-muted/50 p-3 text-sm">
                    {selEntries.map((f) => <li key={idOf(f)} className="truncate">{f.name}</li>)}
                  </ul>
                  <div className="mt-4 flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => setConfirmDelete(false)}>Cancel</Button>
                    <Button variant="destructive" size="sm" onClick={doDelete}>Delete</Button>
                  </div>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
