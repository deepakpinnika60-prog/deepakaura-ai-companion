import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { X, Pin, Pencil, FolderPlus, Archive, ShieldCheck, Lock, Bot, Video, AppWindow, Cloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Search,
  Plus,
  Trash2,
  MessageSquare,
  ImageIcon,
  FolderKanban,
  Library,
  Puzzle,
} from "lucide-react";
import type { WorkspaceView } from "@/components/AuraWorkspace";

export type SidebarHistoryItem = {
  id: string;
  query: string;
  reply?: string;
  title?: string;
  ts: number;
};

export function AuraSidebar({
  open,
  onOpenChange,
  history,
  query,
  setQuery,
  onDelete,
  onRename,
  onClear,
  onSelect,
  onNewChat,
  user,
  avatarUrl,
  onOpenProfileSheet,
  onOpenWorkspace,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  history: SidebarHistoryItem[];
  query: string;
  setQuery: (v: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onClear: () => void;
  onSelect: (item: SidebarHistoryItem) => void;
  onNewChat: () => void;
  user: { name: string; email: string };
  avatarUrl?: string | null;
  onOpenProfileSheet: () => void;
  onOpenWorkspace: (view: WorkspaceView) => void;
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const initial = (user.name || user.email || "?").trim().charAt(0).toUpperCase();

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (h) =>
        (h.title ?? "").toLowerCase().includes(q) ||
        h.query.toLowerCase().includes(q) ||
        (h.reply ?? "").toLowerCase().includes(q),
    );
  }, [history, query]);

  type Meta = { pinned?: boolean; archived?: boolean; locked?: string; project?: string };
  const [meta, setMetaAll] = useState<Record<string, Meta>>({});
  const [menuId, setMenuId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const pressTimer = useRef<number | null>(null);
  const longFired = useRef(false);
  useEffect(() => { try { setMetaAll(JSON.parse(localStorage.getItem("aura.chatMeta") || "{}")); } catch { /* noop */ } }, []);
  const setMeta = (id: string, patch: Meta) => setMetaAll((all) => {
    const next = { ...all, [id]: { ...all[id], ...patch } };
    try { localStorage.setItem("aura.chatMeta", JSON.stringify(next)); } catch { /* noop */ }
    return next;
  });
  const startPress = (id: string) => {
    longFired.current = false;
    pressTimer.current = window.setTimeout(() => { longFired.current = true; try { navigator.vibrate?.(15); } catch { /* noop */ } setMenuId(id); }, 450);
  };
  const cancelPress = () => { if (pressTimer.current) window.clearTimeout(pressTimer.current); pressTimer.current = null; };
  const openChat = (h: SidebarHistoryItem) => {
    const lock = meta[h.id]?.locked;
    if (lock) { const p = window.prompt("This chat is locked. Enter PIN"); if (p !== lock) { if (p !== null) toast.error("Wrong PIN"); return; } }
    onSelect(h);
  };
  const archivedCount = items.filter((h) => meta[h.id]?.archived).length;
  const visible = items.filter((h) => !!meta[h.id]?.archived === showArchived);

  const shortcuts: Array<{ label: string; Icon: typeof ImageIcon; view: WorkspaceView }> = [
    { label: "Images", Icon: ImageIcon, view: "images" },
    { label: "Library", Icon: Library, view: "library" },
    { label: "Plugins", Icon: Puzzle, view: "plugins" },
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="left"
        className="aura-settings flex w-[86vw] flex-col border-r border-settings-line bg-settings p-0 sm:max-w-sm [&>button:first-of-type]:hidden"
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              "linear-gradient(transparent 1px, transparent 1px), linear-gradient(90deg, transparent 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        />

        <SheetHeader className="relative flex h-16 shrink-0 flex-row items-center justify-between space-y-0 px-4 text-left">
          <div className="text-[11px] font-medium uppercase tracking-[0.24em] text-aura">AURA · Menu</div>
          <SheetTitle className="sr-only">Chats</SheetTitle>
          <SheetDescription className="sr-only">Chats, search and account menu</SheetDescription>
          <button type="button" aria-label="Close menu" onClick={() => onOpenChange(false)}
            className="z-50 flex h-10 w-10 items-center justify-center rounded-full border border-settings-line bg-settings-card text-foreground transition active:scale-95">
            <X className="h-5 w-5" strokeWidth={1.8} />
          </button>
        </SheetHeader>

        {/* 1. Search chats */}
        <div className="relative shrink-0 px-2 pb-1">
          {searchOpen ? (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--aura-lav)]/70" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onBlur={() => { if (!query.trim()) setSearchOpen(false); }}
                placeholder="Search chats"
                className="w-full rounded-lg border border-[color:var(--aura-lav)]/40 bg-background/60 py-2 pl-9 pr-8 text-sm text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-[color:var(--aura-lav)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground hover:text-foreground"
                >
                  ✕
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-11 w-full items-center gap-3 rounded-2xl border border-settings-line bg-settings-card/70 px-3 text-left text-sm text-muted-foreground transition"
            >
              <Search className="h-4 w-4 text-muted-foreground" />
              <span>Search chats</span>
            </button>
          )}
        </div>

        {/* 2. Workspace shortcuts */}
        <div className="relative shrink-0 px-2 pb-2">
          <Button asChild variant="ghost" className="h-auto w-full justify-start gap-3 px-3 py-2.5"><Link to="/apps" onClick={() => onOpenChange(false)}><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-aura/15"><AppWindow className="h-4 w-4 text-aura" /></span>My Apps</Link></Button>
          {shortcuts.map(({ label, Icon, view }) => (
            <button
              key={label}
              type="button"
              onClick={() => { onOpenChange(false); onOpenWorkspace(view); }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-foreground transition hover:bg-muted/50"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-aura/15"><Icon className="h-4 w-4 text-aura" /></span>
              <span className="text-[15px]">{label}</span>
            </button>
          ))}
          <Link
            to="/meetings"
            onClick={() => onOpenChange(false)}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-foreground transition hover:bg-muted/50"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-aura/15"><Video className="h-4 w-4 text-aura" /></span>
            <span className="text-[15px]">Meetings</span>
          </Link>
          <Link
            to="/max"
            onClick={() => onOpenChange(false)}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-foreground transition hover:bg-muted/50"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-aura/15"><Bot className="h-4 w-4 text-aura" /></span>
            <span className="text-[15px]">MAX</span>
          </Link>
          <Link
            to="/skycloud"
            onClick={() => onOpenChange(false)}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-foreground transition hover:bg-muted/50"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-aura/15"><Cloud className="h-4 w-4 text-aura" /></span>
            <span className="text-[15px]">Sky Cloud</span>
            <span className="ml-auto text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Neuron</span>
          </Link>
        </div>

        {/* 3. Chats in the middle */}
        <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-2">
          <div className="px-3 pb-1 pt-2 text-[11px] font-medium text-muted-foreground">Chats</div>
          <div className="pb-4">
            {history.length === 0 ? (
              <div className="px-3 py-10 text-center text-xs text-muted-foreground">
                No chats yet. Your conversations will appear here.
              </div>
            ) : items.length === 0 ? (
              <div className="px-3 py-10 text-center text-xs text-muted-foreground">
                No chats match “{query}”.
              </div>
            ) : (
              <>
                {[
                  { label: "Pinned", list: visible.filter((h) => meta[h.id]?.pinned) },
                  { label: "", list: visible.filter((h) => !meta[h.id]?.pinned) },
                ].filter((g) => g.list.length).map((g) => (
                  <div key={g.label || "all"}>
                    {g.label && <div className="px-3 pb-1 pt-2 text-[11px] font-medium text-muted-foreground">{g.label}</div>}
                    <ul>
                      {g.list.map((h) => {
                        const m = meta[h.id] ?? {};
                        return (
                          <li key={h.id} className="relative">
                            <DropdownMenu open={menuId === h.id} onOpenChange={(o) => setMenuId(o ? h.id : null)}>
                              <DropdownMenuTrigger asChild>
                                <button
                                  type="button"
                                  onPointerDown={(e) => { e.preventDefault(); startPress(h.id); }}
                                  onPointerUp={cancelPress}
                                  onPointerLeave={cancelPress}
                                  onPointerMove={cancelPress}
                                  onContextMenu={(e) => { e.preventDefault(); setMenuId(h.id); }}
                                  onClick={(e) => { e.preventDefault(); if (longFired.current) { longFired.current = false; return; } openChat(h); }}
                                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); openChat(h); } }}
                                  className="flex w-full select-none items-center gap-2.5 rounded-lg py-2 pl-3 pr-3 text-left transition hover:bg-muted/50 [-webkit-touch-callout:none]"
                                >
                                  {m.locked ? <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" /> : m.pinned ? <Pin className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" /> : <MessageSquare className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />}
                                  <span className="truncate text-sm text-foreground/95">{h.title?.trim() || h.query}</span>
                                  {m.project && <span className="ml-auto shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">{m.project}</span>}
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="min-w-52 rounded-2xl p-2">
                                <DropdownMenuItem onSelect={() => setMeta(h.id, { pinned: !m.pinned })}><Pin className="mr-2 h-4 w-4" />{m.pinned ? "Unpin" : "Pin"}</DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => { const t = window.prompt("Rename chat", h.title?.trim() || h.query); if (t?.trim()) onRename(h.id, t.trim()); }}><Pencil className="mr-2 h-4 w-4" />Rename</DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => { const p = window.prompt("Project name", m.project ?? ""); if (p !== null) setMeta(h.id, { project: p.trim() || undefined }); }}><FolderPlus className="mr-2 h-4 w-4" />Add to project</DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => { setMeta(h.id, { archived: !m.archived }); toast.success(m.archived ? "Unarchived" : "Chat archived"); }}><Archive className="mr-2 h-4 w-4" />{m.archived ? "Unarchive" : "Archive"}</DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => {
                                  if (m.locked) { const p = window.prompt("Enter PIN to unlock"); if (p === m.locked) setMeta(h.id, { locked: undefined }); else if (p !== null) toast.error("Wrong PIN"); return; }
                                  const p = window.prompt("Set a PIN for this chat (4+ digits)"); if (p && p.length >= 4) { setMeta(h.id, { locked: p }); toast.success("Chat locked"); } else if (p !== null) toast.error("PIN too short");
                                }}><ShieldCheck className="mr-2 h-4 w-4" />{m.locked ? "Unlock chat" : "Lock chat"}</DropdownMenuItem>
                                <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => { if (window.confirm("Delete this chat?")) onDelete(h.id); }}><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
                {archivedCount > 0 && (
                  <button type="button" onClick={() => setShowArchived((v) => !v)} className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-muted-foreground hover:bg-muted/50">
                    <Archive className="h-3.5 w-3.5" /> {showArchived ? "Hide archived" : `Archived chats (${archivedCount})`}
                  </button>
                )}
              </>
            )}
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-muted-foreground transition hover:bg-[color:var(--jarvis-red)]/10 hover:text-[color:var(--jarvis-red)]"
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear all chats
              </button>
            )}
          </div>
        </div>

        {/* 4. Bottom bar: New chat (left) + Profile sheet (right) */}
        <div className="relative shrink-0 border-t border-border/30 p-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => { onOpenChange(false); onNewChat(); }}
              className="flex items-center gap-2 rounded-full bg-muted/50 px-3.5 py-2 text-sm text-foreground transition hover:bg-muted"
            >
              <Plus className="h-4 w-4" />
              New chat
            </button>
            <button
              type="button"
              onClick={() => { onOpenChange(false); onOpenProfileSheet(); }}
              aria-label="Open profile menu"
              className="flex items-center gap-2 rounded-full px-2 py-1.5 transition hover:bg-muted/50"
            >
              <span className="max-w-[90px] truncate text-sm text-foreground">{user.name}</span>
              <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[color:var(--aura-lav)] to-[color:var(--jarvis-gold)] text-background">
                {avatarUrl ? (
                  <img src={avatarUrl} alt={user.name} className="h-full w-full object-cover" />
                ) : (
                  <span className="font-hud text-xs font-bold">{initial}</span>
                )}
              </span>
            </button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
