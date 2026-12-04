import { useMemo, useState } from "react";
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
  Home,
  LayoutGrid,
  List,
  HardDrive,
  Search,
  Settings,
  Star,
  Trash2,
  Upload,
  Users,
  Plus,
  MoreVertical,
  Bell,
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

type FileItem = {
  id: string;
  name: string;
  kind: "folder" | "doc" | "image" | "video" | "audio" | "archive" | "code";
  size: string;
  modified: string;
  owner: string;
  starred?: boolean;
};

const FILES: FileItem[] = [
  { id: "f1", name: "Documents", kind: "folder", size: "—", modified: "Dec 3, 2026", owner: "me" },
  { id: "f2", name: "Photos", kind: "folder", size: "—", modified: "Dec 1, 2026", owner: "me" },
  { id: "f3", name: "q4-report.pdf", kind: "doc", size: "2.4 MB", modified: "Today, 09:14", owner: "me" },
  { id: "f4", name: "IMG_2041.jpg", kind: "image", size: "8.1 MB", modified: "Yesterday, 18:02", owner: "me" },
  { id: "f5", name: "demo.mp4", kind: "video", size: "412 MB", modified: "Dec 2, 2026", owner: "me" },
  { id: "f6", name: "podcast-ep3.mp3", kind: "audio", size: "38 MB", modified: "Nov 28, 2026", owner: "me" },
  { id: "f7", name: "backup-2026.zip", kind: "archive", size: "1.2 GB", modified: "Nov 25, 2026", owner: "me" },
  { id: "f8", name: "app.tsx", kind: "code", size: "12 KB", modified: "Dec 4, 2026", owner: "me", starred: true },
  { id: "f9", name: "notes.md", kind: "doc", size: "4 KB", modified: "Dec 4, 2026", owner: "me" },
  { id: "f10", name: "Shared folder", kind: "folder", size: "—", modified: "Nov 30, 2026", owner: "team" },
];

const NAV = [
  { id: "home", label: "Home", icon: Home },
  { id: "my", label: "My Drive", icon: HardDrive, active: true },
  { id: "shared", label: "Shared with me", icon: Users },
  { id: "recent", label: "Recent", icon: Clock },
  { id: "starred", label: "Starred", icon: Star },
  { id: "trash", label: "Trash", icon: Trash2 },
];

const FOLDERS = ["Documents", "Photos", "Shared folder"];

const KIND_ICON: Record<FileItem["kind"], typeof FileText> = {
  folder: Folder,
  doc: FileText,
  image: FileImage,
  video: FileVideo,
  audio: FileAudio,
  archive: FileArchive,
  code: FileCode,
};

const KIND_COLOR: Record<FileItem["kind"], string> = {
  folder: "text-amber-500",
  doc: "text-blue-500",
  image: "text-emerald-500",
  video: "text-violet-500",
  audio: "text-rose-500",
  archive: "text-orange-500",
  code: "text-cyan-600",
};

export default function App() {
  const [view, setView] = useState<"list" | "grid">("list");
  const [dark, setDark] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");

  const filtered = useMemo(
    () => FILES.filter((f) => f.name.toLowerCase().includes(query.toLowerCase())),
    [query],
  );

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className={dark ? "dark" : ""}>
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        {/* Top bar */}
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
              U
            </div>
          </div>
        </header>

        <div className="flex flex-1 min-h-0">
          {/* Sidebar */}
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

            <p className="px-3 pt-5 pb-1 text-xs font-medium text-muted-foreground">My Drive</p>
            <div className="space-y-0.5">
              {FOLDERS.map((f) => (
                <button
                  key={f}
                  className="flex w-full items-center gap-3 rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent pl-6"
                >
                  <ChevronRight className="h-3 w-3" />
                  <Folder className="h-4 w-4 text-amber-500" />
                  {f}
                </button>
              ))}
            </div>

            <div className="mt-8 px-3">
              <p className="text-xs text-muted-foreground">Storage</p>
              <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden">
                <div className="h-full w-2/3 bg-primary rounded-full" />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">12 GB of 15 GB used</p>
            </div>
          </aside>

          {/* Main */}
          <main className="flex-1 min-w-0 flex flex-col">
            <div className="flex items-center gap-3 px-6 pt-4 pb-2 flex-wrap">
              <Button size="sm"><Upload className="h-4 w-4" /> Upload</Button>
              <Button size="sm" variant="outline"><Folder className="h-4 w-4" /> New folder</Button>
              {selected.size > 0 && (
                <span className="text-sm text-muted-foreground inline-flex items-center gap-1">
                  <Check className="h-4 w-4" /> {selected.size} selected
                </span>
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

            <div className="px-6">
              <p className="text-sm text-muted-foreground pb-2">
                My Drive <span className="text-muted-foreground/60">/ {filtered.length} items</span>
              </p>
            </div>

            <div className="flex-1 overflow-auto px-6 pb-6">
              {view === "list" ? (
                <div className="rounded-2xl border overflow-hidden">
                  <div className="grid grid-cols-[2rem_1fr_12rem_6rem_2rem] items-center gap-2 border-b bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                    <Checkbox
                      checked={selected.size > 0 && selected.size === filtered.length}
                      onCheckedChange={() =>
                        setSelected(
                          selected.size === filtered.length ? new Set() : new Set(filtered.map((f) => f.id)),
                        )
                      }
                    />
                    <span>Name</span>
                    <span>Modified</span>
                    <span className="text-right">Size</span>
                    <span />
                  </div>
                  {filtered.map((f) => {
                    const Icon = KIND_ICON[f.kind];
                    const isSel = selected.has(f.id);
                    return (
                      <div
                        key={f.id}
                        className={cn(
                          "grid grid-cols-[2rem_1fr_12rem_6rem_2rem] items-center gap-2 px-3 py-2.5 border-b last:border-0 text-sm hover:bg-accent/60 cursor-pointer",
                          isSel && "bg-primary/10",
                        )}
                        onClick={() => toggle(f.id)}
                      >
                        <Checkbox checked={isSel} onCheckedChange={() => toggle(f.id)} />
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon className={cn("h-5 w-5 shrink-0", KIND_COLOR[f.kind])} />
                          <span className="truncate font-medium">{f.name}</span>
                          {f.starred && <Star className="h-3 w-3 fill-amber-400 text-amber-400" />}
                        </span>
                        <span className="text-muted-foreground truncate">{f.modified}</span>
                        <span className="text-muted-foreground text-right">{f.size}</span>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={(e) => e.stopPropagation()}>
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem>Open</DropdownMenuItem>
                            <DropdownMenuItem>Share</DropdownMenuItem>
                            <DropdownMenuItem>Rename</DropdownMenuItem>
                            <DropdownMenuItem>Download</DropdownMenuItem>
                            <DropdownMenuItem>Move to trash</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    );
                  })}
                  {filtered.length === 0 && (
                    <p className="py-10 text-center text-sm text-muted-foreground">No files match your search.</p>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                  {filtered.map((f) => {
                    const Icon = KIND_ICON[f.kind];
                    return (
                      <div
                        key={f.id}
                        onClick={() => toggle(f.id)}
                        className={cn(
                          "rounded-2xl border p-3 cursor-pointer hover:bg-accent/50",
                          selected.has(f.id) && "bg-primary/10 border-primary/30",
                        )}
                      >
                        <div className="flex aspect-[4/3] items-center justify-center rounded-xl bg-muted/60">
                          <Icon className={cn("h-10 w-10", KIND_COLOR[f.kind])} />
                        </div>
                        <p className="mt-2 truncate text-sm font-medium">{f.name}</p>
                        <p className="text-xs text-muted-foreground">{f.modified}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
