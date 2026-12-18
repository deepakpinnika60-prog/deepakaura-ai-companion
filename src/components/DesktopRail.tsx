import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { AudioLines, Bot, Crown, MessageSquarePlus, Plug, Search, Trash2, Video, AppWindow } from "lucide-react";
import { SkyCloudButton } from "@/components/skycloud/SkyCloudButton";
import { Button } from "@/components/ui/button";
import { AuraLogo } from "@/components/AuraMark";

type Chat = { id: string; query: string; title?: string; ts: number };
type Props<T extends Chat> = {
  history: T[];
  onSelect: (item: T) => void;
  onDelete: (id: string) => void;
  onNewChat: () => void;
  onOpenVoice: () => void;
  onOpenPlugins: () => void;
  onOpenProfile: () => void;
  onUpgrade: () => void;
  isUltra: boolean;
  name: string;
  avatarUrl?: string | null;
};

const nav = "group flex h-10 w-full items-center justify-start gap-3 rounded-md px-3 py-2 text-[13.5px] text-muted-foreground transition hover:bg-foreground/[0.06] hover:text-foreground";
const navIcon = "h-[17px] w-[17px] shrink-0 transition group-hover:text-aura";

/** Groups chats like Lovable/ChatGPT: Today, Yesterday, Last 7 days, Older. */
function bucket(ts: number, now = Date.now()): string {
  const day = 86_400_000;
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  if (ts >= start.getTime()) return "Today";
  if (ts >= start.getTime() - day) return "Yesterday";
  if (ts >= start.getTime() - 6 * day) return "Last 7 days";
  return "Older";
}

/**
 * Laptop/desktop browsers (lg and up): a full, always-open workspace sidebar — logo, new chat,
 * search, features, recent chats, upgrade and account — so the big screen is used properly. Phones keep the menu button.
 */
export function DesktopRail<T extends Chat>({ history, onSelect, onDelete, onNewChat, onOpenVoice, onOpenPlugins, onOpenProfile, onUpgrade, isUltra, name, avatarUrl }: Props<T>) {
  const [q, setQ] = useState("");
  const term = q.trim().toLowerCase();
  const shown = history.filter((h) => (h.title || h.query || "").toLowerCase().includes(term)).slice(0, 60);
  const groups: [string, T[]][] = [];
  for (const h of shown) {
    const b = bucket(h.ts);
    const g = groups.find((x) => x[0] === b);
    if (g) g[1].push(h); else groups.push([b, [h]]);
  }

  return (
    <aside aria-label="AURA" className="aura-desk-side fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-border/60 bg-card/40 backdrop-blur-xl lg:flex">
      <div className="flex h-16 items-center gap-2.5 px-4">
        <AuraLogo size={30} variant="home" />
        <div className="leading-none">
          <p className="font-aura text-[15px] tracking-[0.38em] text-foreground">AURA</p>
          <p className="mt-1 font-hud text-[7px] tracking-[0.45em] text-muted-foreground">AI ASSISTANT</p>
        </div>
      </div>

      <div className="space-y-2 px-3">
        <Button variant="ghost" type="button" onClick={onNewChat}
          className="flex w-full items-center gap-2.5 h-11 justify-start rounded-md border border-aura/40 bg-aura/10 px-3 py-2.5 text-sm font-medium text-foreground transition hover:border-aura hover:bg-aura/15">
          <MessageSquarePlus className="h-4 w-4 text-aura" strokeWidth={1.75} />New chat
        </Button>
        <label className="flex items-center gap-2 rounded-md border border-border/70 bg-background/60 px-3 py-2 focus-within:border-aura/60">
          <Search className="h-3.5 w-3.5 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats" aria-label="Search chats"
            className="w-full bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground" />
        </label>
      </div>

      <nav className="mt-3 space-y-0.5 px-3">
        <Button asChild variant="ghost" className={nav}><Link to="/apps"><AppWindow className={navIcon} strokeWidth={1.6} />My Apps</Link></Button>
        <Button variant="ghost" type="button" onClick={onOpenVoice} className={nav}><AudioLines className={navIcon} strokeWidth={1.6} />Live voice</Button>
        <Link to="/max" className={nav}><Bot className={navIcon} strokeWidth={1.6} />MAX<span className="ml-auto rounded-full bg-aura/15 px-1.5 py-0.5 font-hud text-[8px] tracking-[0.18em] text-aura">AGENT</span></Link>
        <Link to="/meetings" className={nav}><Video className={navIcon} strokeWidth={1.6} />Meetings</Link>
        <Button variant="ghost" type="button" onClick={onOpenPlugins} className={nav}><Plug className={navIcon} strokeWidth={1.6} />Plugins</Button>
      </nav>

      <div className="mx-4 my-3 h-px bg-border/70" />

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {groups.length === 0 && <p className="px-3 py-6 text-center text-xs text-muted-foreground">{term ? "No chats match." : "Your chats will appear here."}</p>}
        {groups.map(([label, items]) => (
          <div key={label} className="mb-3">
            <p className="px-3 pb-1 font-hud text-[9px] tracking-[0.3em] text-muted-foreground/80">{label.toUpperCase()}</p>
            {items.map((h) => (
              <div key={h.id} className="group flex items-center rounded-lg hover:bg-foreground/[0.06]">
                <Button variant="ghost" type="button" onClick={() => onSelect(h)} className="h-9 min-w-0 flex-1 justify-start truncate px-3 py-1.5 text-left text-[13px] text-foreground/90">{h.title || h.query}</Button>
                <Button variant="ghost" type="button" aria-label="Delete chat" onClick={() => onDelete(h.id)} size="icon-sm" title="Delete chat" className="mr-1 opacity-0 text-muted-foreground hover:text-destructive group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="space-y-2 border-t border-border/60 p-3">
        {!isUltra && (
          <Button variant="ghost" type="button" onClick={onUpgrade}
            className="group relative h-auto w-full flex-col items-start gap-0 whitespace-normal rounded-md border border-aura/35 bg-aura/5 p-3 text-left transition hover:border-aura">
            <span className="flex items-center gap-2 text-sm font-medium text-foreground"><Crown className="h-4 w-4 text-aura" />Get AURA Ultra</span>
            <span className="mt-1 block text-[11px] leading-snug text-muted-foreground">Unlimited MAX, Meetings, images & files</span>
          </Button>
        )}
        <div className="flex items-center gap-1">
          <Button variant="ghost" type="button" onClick={onOpenProfile} className="flex h-auto min-w-0 flex-1 items-center justify-start gap-2.5 rounded-md p-1.5 text-left transition hover:bg-foreground/[0.06]">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-aura/40 bg-card font-serif text-sm text-aura">
              {avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" /> : name.charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] text-foreground">{name}</span>
              <span className="block text-[10.5px] text-muted-foreground">{isUltra ? "AURA Ultra" : "Free plan"}</span>
            </span>
          </Button>
          <SkyCloudButton className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-foreground/[0.06] hover:text-aura" />
        </div>
      </div>
    </aside>
  );
}
