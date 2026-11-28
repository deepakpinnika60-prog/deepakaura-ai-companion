import { useState } from "react";
import { Plug, Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConnectedApps } from "@/components/McpApps";
import { insertPluginMention, pluginMention } from "@/lib/pluginChat";

export function PluginPicker({ text, onChange, onManage, disabled }: {
  text: string; onChange: (text: string) => void; onManage: () => void; disabled: boolean;
}) {
  const apps = useConnectedApps() ?? [];
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const selected = pluginMention(text, apps)?.app;
  const query = text.startsWith("@") && !selected ? text.slice(1).toLowerCase() : null;
  const show = (open && false) || (query !== null && dismissed !== text);
  const matches = apps.filter((a) => a.status === "connected" && (!query || a.name.toLowerCase().includes(query)));
  return <div className="absolute bottom-full left-0">
    {show && <div className="absolute bottom-full left-0 mb-3 w-64 max-w-[calc(100vw-3rem)] overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-md">
      <div className="border-b border-border px-3 py-2 text-xs font-medium">Plugins</div>
      <div className="max-h-56 overflow-y-auto">
        {matches.map((a) => <Button key={a.id} type="button" variant="ghost" className="h-auto w-full justify-start whitespace-normal rounded-none px-3 py-3 text-left" onClick={() => { onChange(selected ? `@${a.name} ${pluginMention(text, apps)?.prompt ?? ""}` : insertPluginMention(text, a.name)); setOpen(false); setDismissed(text); }}>
          <Plug className="text-primary" /><span className="min-w-0 flex-1 break-words">{a.name}</span>{selected?.id === a.id && <Check />}
        </Button>)}
        {!matches.length && <p className="px-3 py-3 text-xs text-muted-foreground">{apps.length ? "No matching connected apps" : "No connected apps"}</p>}
      </div>
      <Button type="button" variant="ghost" className="w-full justify-start rounded-none border-t border-border" onClick={() => { setOpen(false); setDismissed(text); onManage(); }}><Plus />Connect apps</Button>
    </div>}
  </div>;
}