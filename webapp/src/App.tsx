import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Clock,
  Folder,
  FileText,
  FileImage,
  FileVideo,
  FileAudio,
  FileArchive,
  FileCode,
  File,
  HardDrive,
  Home,
  LayoutGrid,
  List,
  Search,
  Settings,
  Star,
  Trash2,
  Upload,
  Users,
  Plus,
  MoreVertical,
  Bell,
  X,
  Moon,
  Sun,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { fetchLs, humansize, kindOf, splitPath, type LsEntry, type LsResult } from "@/lib/api";
import { deleteItem, mkdir as apiMkdir, uploadFile, type UploadProgress } from "@/lib/upload";

interface ActiveUpload {
  id: string;
  name: string;
  progress: UploadProgress;
  controller: AbortController;
}

const MOCK_FILES: LsEntry[] = [
  { name: "Documents", href: "Documents/", sz: 0, ext: "---", dt: "2026-12-03 10:00:00", ts: 0, isDir: true, tags: {} },
  { name: "Photos", href: "Photos/", sz: 0, ext: "---", dt: "2026-12-01 10:00:00", ts: 0, isDir: true, tags: {} },
  { name: "q4-report.pdf", href: "q4-report.pdf", sz: 2_500_000, ext: "pdf", dt: "2026-12-04 09:14:00", ts: 0, isDir: false, tags: {} },
  { name: "IMG_2041.jpg", href: "IMG_2041.jpg", sz: 8_500_000, ext: "jpg", dt: "2026-12-03 18:02:00", ts: 0, isDir: false, tags: {} },
  { name: "demo.mp4", href: "demo.mp4", sz: 432_000_000, ext: "mp4", dt: "2026-12-02 10:00:00", ts: 0, isDir: false, tags: {} },
  { name: "podcast-ep3.mp3", href: "podcast-ep3.mp3", sz: 40_000_000, ext: "mp3", dt: "2026-11-28 10:00:00", ts: 0, isDir: false, tags: {} },
  { name: "backup-2026.zip", href: "backup-2026.zip", sz: 1_260_000_000, ext: "zip", dt: "2026-11-25 10:00:00", ts: 0, isDir: false, tags: {} },
  { name: "app.tsx", href: "app.tsx", sz: 12_000, ext: "tsx", dt: "2026-12-04 10:00:00", ts: 0, isDir: false, tags: {} },
  { name: "notes.md", href: "notes.md", sz: 4_000, ext: "md", dt: "2026-12-04 10:00:00", ts: 0, isDir: false, tags: {} },
  { name: "Shared folder", href: "Shared folder/", sz: 0, ext: "---", dt: "2026-11-30 10:00:00", ts: 0, isDir: true, tags: {} },
];

const NAV = [
  { id: "home", label: "Home", icon: Home },
  { id: "my", label: "My Drive", icon: HardDrive, active: true },
  { id: "shared", label: "Shared with me", icon: Users },
  { id: "recent", label: "Recent", icon: Clock },
  { id: "starred", label: "Starred", icon: Star },
  { id: "trash", label: "Trash", icon: Trash2 },
];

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
  if (!dt) return "—";
  const m = dt.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})/);
  if (m) return `${m[1]} ${m[2]}`;
  return dt;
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

  const usingMock = error !== null && data === null;
  // Volumes at root come back as dirs; inside a volume dirs are folders.
  const isRoot = path === "/" || path === "";
  const entries: LsEntry[] = useMemo(() => {
    if (data) return [...data.dirs, ...data.files];
    if (error) return MOCK_FILES;
    return [];
  }, [data, error]);

  const filtered = useMemo(
    () => entries.filter((f) => f.name.toLowerCase().includes(query.toLowerCase())),
    [entries, query],
  );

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
    setPath(next.replace("//", "/"));
  }

  function crumbTo(n: number) {
    setSelected(new Set());
    setPath(n <= 0 ? "/" : "/" + crumbs.slice(0, n).join("/") + "/");
  }

  const perms = data?.perms ?? (error ? ["read", "write", "delete"] : []);
  const canWrite = perms.includes("write");
  const canDelete = perms.includes("delete");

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
    const names = [...selected];
    try {
      for (const name of names) {
        const entry = entries.find((e) => e.name === name);
        const base = path.endsWith("/") ? path : path + "/";
        const itemPath = base + encodeURIComponent(name) + (entry?.isDir ? "/" : "");
        await deleteItem(itemPath);
      }
      setConfirmDelete(false);
      setSelected(new Set());
      setOpError(null);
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
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-semibold">
              C
            </div>
            <span className="font-semibold tracking-tight">copyparty</span>
            <Badge variant="secondary" className="ml-1">new UI</Badge>
          </div>

          <div className="relative flex-1 max-w-xl mx-auto">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search in Drive"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9 rounded-full bg-muted/60 border-transparent focus-visible:bg-background"
            />
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Button variant="ghost" size="icon" aria-label="Notifications">
              <Bell className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Toggle theme"
              onClick={() => setDark((d) => !d)}
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Button variant="ghost" size="icon" aria-label="Settings">
              <Settings className="h-4 w-4" />
            </Button>
            <div className="ml-2 h-8 w-8 rounded-full bg-primary/90 text-primary-foreground flex items-center justify-center text-xs font-semibold">
              {(data?.acct ?? "?").slice(0, 1).toUpperCase()}
            </div>
          </div>
        </header>

        <div className="flex flex-1 min-h-0">
          <aside className="w-60 shrink-0 border-r p-3 hidden md:block">
            <Button className="w-full justify-start gap-2 rounded-full px-4 mb-3">
              <Plus className="h-4 w-4" /> New
            </Button>
            <nav className="space-y-0.5">
              {NAV.map((item) => (
                <button
                  key={item.id}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-full px-3 py-2 text-sm text-left hover:bg-accent",
                    item.active && "bg-primary/10 text-primary font-medium",
                  )}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  {item.label}
                  {item.id === "my" && <ChevronDown className="h-3 w-3 ml-auto" />}
                </button>
              ))}
            </nav>

            {data && data.dirs.length > 0 && (
              <>
                <p className="px-3 pt-5 pb-1 text-xs font-medium text-muted-foreground">Volumes</p>
                <div className="space-y-0.5">
                  {data.dirs.slice(0, 10).map((d) => (
                    <button
                      key={d.name}
                      onClick={() => setPath("/" + encodeURIComponent(d.name) + "/")}
                      className="flex w-full items-center gap-3 rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent pl-6"
                    >
                      <ChevronRight className="h-3 w-3" />
                      <Folder className="h-4 w-4 text-amber-500" />
                      <span className="truncate">{d.name}</span>
                    </button>
                  ))}
                </div>
              </>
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
                Backend unreachable ({error}). {usingMock ? "Showing demo files. Start copyparty and reload." : `Failed to load ${path}.`}
                {!usingMock && (
                  <button className="ml-2 underline" onClick={() => load(path)}>Retry</button>
                )}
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
                  >
                    <List className="h-4 w-4" />
                  </Button>
                  <Button
                    variant={view === "grid" ? "secondary" : "ghost"}
                    size="icon"
                    className="h-7 w-7 rounded-full"
                    onClick={() => setView("grid")}
                    aria-label="Grid view"
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </Button>
                </div>
                <Button variant="ghost" size="sm" className="text-muted-foreground">
                  Name <ChevronDown className="h-3 w-3" />
                </Button>
              </div>
            </div>

            <div className="px-6 pb-2 flex items-center gap-1 text-sm">
              <button className="text-muted-foreground hover:underline" onClick={() => crumbTo(0)}>
                {isRoot ? "Volumes" : "My Drive"}
              </button>
              {crumbs.map((c, i) => (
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
              {loading && <span className="ml-2 text-muted-foreground animate-pulse">loading…</span>}
              {data?.acct && data.acct !== "*" && (
                <span className="ml-auto text-xs text-muted-foreground">
                  {data.acct} · {data.perms.join(" ")}
                </span>
              )}
            </div>

            <div className="flex-1 overflow-auto px-6 pb-6">
              {view === "list" ? (
                <div className="rounded-2xl border overflow-hidden">
                  <div className="grid grid-cols-[2rem_1fr_12rem_6rem_2rem] items-center gap-2 border-b bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                    <Checkbox
                      checked={selected.size > 0 && selected.size === filtered.length}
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
                    const isSel = selected.has(f.name);
                    return (
                      <div
                        key={f.name}
                        className={cn(
                          "grid grid-cols-[2rem_1fr_12rem_6rem_2rem] items-center gap-2 px-3 py-2.5 border-b last:border-0 text-sm hover:bg-accent/60",
                          f.isDir && "cursor-pointer",
                          isSel && "bg-primary/10",
                        )}
                        onClick={(e) => { e.stopPropagation(); if (f.isDir) open(f); else toggle(f.name); }}
                      >
                        <span onClick={(e) => e.stopPropagation()} className="flex items-center">
                          <Checkbox checked={isSel} onCheckedChange={() => toggle(f.name)} />
                        </span>
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon className={cn("h-5 w-5 shrink-0", KIND_COLOR[kind])} />
                          <span className="truncate font-medium">{f.name}</span>
                        </span>
                        <span className="text-muted-foreground truncate">{fmtDate(f.dt)}</span>
                        <span className="text-muted-foreground text-right">{f.isDir ? "—" : humansize(f.sz)}</span>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={(e) => e.stopPropagation()}>
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => f.isDir ? open(f) : undefined}>
                              {f.isDir ? "Open" : "Open file"}
                            </DropdownMenuItem>
                            <DropdownMenuItem>Share</DropdownMenuItem>
                            <DropdownMenuItem>Rename</DropdownMenuItem>
                            <DropdownMenuItem>Download</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setSelected(new Set([f.name])); setConfirmDelete(true); }}>Move to trash</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    );
                  })}
                  {!loading && filtered.length === 0 && (
                    <p className="py-10 text-center text-sm text-muted-foreground">This folder is empty.</p>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                  {filtered.map((f) => {
                    const kind = kindOf(f);
                    const Icon = KIND_ICON[kind] ?? File;
                    return (
                      <div
                        key={f.name}
                        onClick={() => (f.isDir ? open(f) : toggle(f.name))}
                        className={cn(
                          "rounded-2xl border p-3 hover:bg-accent/50",
                          f.isDir && "cursor-pointer",
                          selected.has(f.name) && "bg-primary/10 border-primary/30",
                        )}
                      >
                        <div className="flex aspect-[4/3] items-center justify-center rounded-xl bg-muted/60">
                          <Icon className={cn("h-10 w-10", KIND_COLOR[kind])} />
                        </div>
                        <p className="mt-2 truncate text-sm font-medium">{f.name}</p>
                        <p className="text-xs text-muted-foreground">{fmtDate(f.dt)}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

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

            {showMkdir && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setShowMkdir(false)}>
                <div className="w-80 rounded-2xl bg-background p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
                  <p className="font-medium mb-3">New folder in {path}</p>
                  <Input autoFocus value={mkdirName} onChange={(e) => setMkdirName(e.target.value)} placeholder="Folder name" onKeyDown={(e) => e.key === "Enter" && doMkdir()} />
                  <div className="mt-4 flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => setShowMkdir(false)}>Cancel</Button>
                    <Button size="sm" onClick={doMkdir} disabled={!mkdirName.trim()}>Create</Button>
                  </div>
                </div>
              </div>
            )}

            {confirmDelete && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setConfirmDelete(false)}>
                <div className="w-96 rounded-2xl bg-background p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
                  <p className="font-medium">Delete {selected.size} item{selected.size === 1 ? "" : "s"}?</p>
                  <p className="mt-1 text-sm text-muted-foreground">This cannot be undone. Copyparty keeps no trash bin.</p>
                  <ul className="mt-3 max-h-32 overflow-auto rounded-xl bg-muted/50 p-3 text-sm">
                    {[...selected].map((n) => <li key={n} className="truncate">{n}</li>)}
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
