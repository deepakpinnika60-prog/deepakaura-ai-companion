import { useState } from "react";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import { workedFor } from "@/lib/chatSteps";
import type { MaxPhase } from "@/lib/maxPhases";

/** MAX live work phases — planning, searching the web, checking, writing — with the newest real activity line. */
export function MaxProcess({ phases, running, latest, ms }: { phases: MaxPhase[]; running: boolean; latest?: string; ms: number }) {
  const [open, setOpen] = useState(false);
  if (!running) {
    return (
      <div>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
          className="inline-flex items-center gap-1.5 rounded-full border border-border/70 px-3 py-1.5 text-[12px] text-muted-foreground transition hover:border-aura/50 hover:text-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-aura" />{workedFor(ms)} · {phases.length} stages
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {open && <div className="mt-3 pl-1"><ol className="flex flex-col gap-2 border-l border-aura/30 pl-4">{phases.map((p) => (
          <li key={p.label} className="relative flex items-center gap-2.5 text-[13px] text-muted-foreground">
            <span className="absolute -left-[22.5px] flex h-[13px] w-[13px] items-center justify-center rounded-full bg-aura text-primary-foreground"><Check className="h-2.5 w-2.5" strokeWidth={3} /></span>{p.label}
          </li>))}</ol></div>}
      </div>
    );
  }
  return (
    <div className="max-process rounded-2xl border border-aura/25 bg-aura/5 px-5 py-4" aria-live="polite">
      <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.2em] text-aura">MAX is working</p>
      <ol className="flex flex-col gap-2.5 border-l border-aura/30 pl-4">
        {phases.map((p) => (
          <li key={p.key} className={`relative text-[13px] ${p.state === "pending" ? "opacity-45" : ""}`}>
            <span className={`absolute -left-[22.5px] top-1 flex h-[13px] w-[13px] items-center justify-center rounded-full ${p.state === "done" ? "bg-aura text-primary-foreground" : "bg-background ring-1 ring-aura"}`}>
              {p.state === "done" ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : p.state === "active" ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-aura" /> : null}
            </span>
            <span className="flex items-center gap-2">
              <span className={p.state === "active" ? "font-medium text-foreground" : "text-muted-foreground"}>{p.label}</span>
              {p.state === "active" && <Loader2 className="h-3.5 w-3.5 animate-spin text-aura" />}
            </span>
            {p.detail && p.state !== "pending" && <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{p.detail}</span>}
          </li>
        ))}
      </ol>
      {latest && <p className="mt-3 border-t border-aura/15 pt-2.5 text-[11px] text-muted-foreground">Now: {latest}</p>}
    </div>
  );
}
