import { useCallback, useEffect, useState } from "react";
import { Brain, Check, Lightbulb, Trash2, Wrench, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { LESSON_TAG, PROPOSAL_TAG, SKILL_PREFIX, parseProposal, parseSkill, proposalGoal } from "@/lib/maxSelf";

type Row = { id: string; content: string; created_at: string };

/** MAX SELF: what MAX taught itself — tools it built, lessons it keeps, upgrades waiting for approval. */
export function MaxSelfPanel({ onStart }: { onStart: (goal: string) => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const load = useCallback(async () => {
    const { data } = await supabase.from("memories").select("id,content,created_at")
      .or(`content.like."${SKILL_PREFIX}%",content.like."${LESSON_TAG}%",content.like."${PROPOSAL_TAG}%"`)
      .order("created_at", { ascending: false }).limit(150);
    setRows((data ?? []) as Row[]);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const forget = async (id: string) => { await supabase.from("memories").delete().eq("id", id); setRows((r) => r.filter((x) => x.id !== id)); };

  const skills = rows.filter((r) => r.content.startsWith(SKILL_PREFIX));
  const lessons = rows.filter((r) => r.content.startsWith(LESSON_TAG));
  const proposals = rows.filter((r) => r.content.startsWith(PROPOSAL_TAG));

  return (
    <section className="mt-8 border-t border-border pt-5" aria-labelledby="max-self">
      <div className="flex items-center gap-2"><Brain className="h-5 w-5 text-aura" /><h2 id="max-self" className="font-serif text-2xl">MAX Self — what MAX taught itself</h2></div>
      <p className="mt-1 text-sm text-muted-foreground">After every task MAX reviews its own work, keeps the lessons, and saves the tools it built and tested. Bigger upgrades wait for your approval.</p>
      <div className="mt-4 grid grid-cols-3 border-y border-border py-4 text-center">
        {([["Tools built", skills.length], ["Lessons kept", lessons.length], ["Upgrades to approve", proposals.length]] as const).map(([l, n]) => (
          <div key={l} className="border-r border-border last:border-0"><span className="block font-serif text-3xl">{n}</span><span className="max-label mt-1 block">{l}</span></div>
        ))}
      </div>

      {proposals.length > 0 && <div className="mt-5 space-y-3">{proposals.map((r) => { const p = parseProposal(r.content); if (!p) return null; return (
        <div key={r.id} className="rounded-lg border border-aura/40 bg-card p-4">
          <div className="flex items-start gap-2"><Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-aura" /><div className="min-w-0 flex-1"><p className="font-medium">{p.title}</p>
            {p.why && <p className="mt-1 text-sm text-muted-foreground">{p.why}</p>}<p className="mt-2 text-sm">{p.change}</p></div></div>
          <div className="mt-3 flex gap-2">
            <Button size="sm" onClick={async () => { onStart(proposalGoal(p)); await forget(r.id); toast.success("Upgrade task ready — press send to let MAX build and test it."); }}><Check className="mr-1 h-4 w-4" />Approve & build</Button>
            <Button size="sm" variant="ghost" onClick={() => void forget(r.id)}><X className="mr-1 h-4 w-4" />Dismiss</Button>
          </div>
        </div>); })}</div>}

      <h3 className="mt-6 mb-2 flex items-center gap-2 font-serif text-lg"><Lightbulb className="h-4 w-4 text-aura" />Lessons</h3>
      {lessons.length ? <ul className="divide-y divide-border">{lessons.map((r) => (
        <li key={r.id} className="flex items-start gap-2 py-2 text-sm"><span className="flex-1">{r.content.slice(LESSON_TAG.length).trim()}</span>
          <button aria-label="Forget this lesson" onClick={() => void forget(r.id)} className="text-muted-foreground hover:text-foreground"><Trash2 className="h-4 w-4" /></button></li>))}</ul>
        : <p className="text-sm text-muted-foreground">No lessons yet — they appear after MAX finishes tasks.</p>}

      <h3 className="mt-6 mb-2 flex items-center gap-2 font-serif text-lg"><Wrench className="h-4 w-4 text-aura" />Tools MAX built</h3>
      {skills.length ? <ul className="divide-y divide-border">{skills.map((r) => { const s = parseSkill(r.content); if (!s) return null; return (
        <li key={r.id} className="py-2"><details><summary className="flex cursor-pointer items-center gap-2 text-sm"><span className="flex-1 font-medium">{s.name}<span className="ml-2 font-normal text-muted-foreground">{s.purpose}</span></span>
          <button aria-label="Delete this tool" onClick={(e) => { e.preventDefault(); void forget(r.id); }} className="text-muted-foreground hover:text-foreground"><Trash2 className="h-4 w-4" /></button></summary>
          <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-muted p-3 text-xs">{s.code}</pre></details></li>); })}</ul>
        : <p className="text-sm text-muted-foreground">No tools yet — MAX keeps every script that runs cleanly on its computer.</p>}
    </section>
  );
}
