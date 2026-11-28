import { useState } from "react";
import { Plug, ShieldCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { authHeaders } from "@/lib/authHeaders";
import { RichAnswer } from "@/components/RichAnswer";

export function PluginResult({ app, tool, confirm }: { app: string; tool?: string; confirm?: { id: string; tool: string; args: Record<string, unknown>; description?: string } }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "cancelled">("idle");
  const [reply, setReply] = useState("");
  async function allow() {
    if (!confirm || state !== "idle") return;
    setState("busy");
    try {
      const res = await fetch("/api/mcp/agent", { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: JSON.stringify({ id: confirm.id, confirm: { tool: confirm.tool, args: confirm.args } }) });
      const data = await res.json() as { reply?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "Action failed");
      setReply(data.reply ?? "Completed"); setState("done");
    } catch (e) { setReply(e instanceof Error ? e.message : "Action failed"); setState("idle"); }
  }
  return <div className="my-3 rounded-lg border border-border bg-card p-3 text-card-foreground">
    <div className="flex items-center gap-2 text-xs font-medium"><Plug className="h-4 w-4 text-primary" />{app}<span className="ml-auto text-muted-foreground">{confirm ? state === "done" ? "Completed" : state === "cancelled" ? "Cancelled" : "Approval required" : "Connected app"}</span></div>
    {tool && <p className="mt-1 break-words text-xs text-muted-foreground">{tool}</p>}
    {confirm && state !== "done" && state !== "cancelled" && <>
      <p className="my-2 text-sm">{confirm.description ?? confirm.tool}</p>
      <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-words text-xs text-muted-foreground">{JSON.stringify(confirm.args, null, 2)}</pre>
      <div className="mt-3 flex gap-2"><Button type="button" size="sm" disabled={state === "busy"} onClick={() => void allow()}>{state === "busy" ? <Loader2 className="animate-spin" /> : <ShieldCheck />}Allow</Button><Button type="button" size="sm" variant="outline" disabled={state === "busy"} onClick={() => setState("cancelled")}>Cancel</Button></div>
    </>}
    {reply && <div className="mt-3 text-sm"><RichAnswer text={reply} /></div>}
  </div>;
}