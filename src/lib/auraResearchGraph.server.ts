import { Annotation, END, START, StateGraph } from "@langchain/langgraph/web";
import { z } from "zod";
import { withAbort } from "./auraAsync";

export type EvidenceSource = { title: string; url: string; snippet: string; pictures?: { url: string; description: string }[] };
export type EvidenceOutcome = "assessed" | "not_assessed" | "insufficient" | "unavailable";
export type ResearchEvidence = { sources: EvidenceSource[]; outcome: EvidenceOutcome; searches: number; gaps: string[] };
export type ResearchStage = { node: "retrieve" | "assess" | "finalize"; searches: number; sources: number; outcome: EvidenceOutcome };
export type ResearchGraphOptions = {
  query: string; signal: AbortSignal; deep?: boolean; initialSources?: Promise<EvidenceSource[]>; budgetMs?: number;
  onSources?: (sources: EvidenceSource[]) => void; onStage?: (stage: ResearchStage) => void;
  search: (query: string, signal: AbortSignal) => Promise<EvidenceSource[]>;
  assess: (sources: EvidenceSource[], signal: AbortSignal) => Promise<string>;
  rank: (sources: EvidenceSource[]) => EvidenceSource[];
};
export const RESEARCH_SEARCH_LIMIT = 2;
const assessment = z.object({ search: z.string().max(380).nullable(), gaps: z.array(z.string().max(300)).max(4).optional() });
const keyOf = (text: string) => text.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
const State = Annotation.Root({
  sources: Annotation<EvidenceSource[]>(), query: Annotation<string>(), queries: Annotation<string[]>(),
  searches: Annotation<number>(), outcome: Annotation<EvidenceOutcome>(), gaps: Annotation<string[]>(),
});

/** Per-request read-only graph. No tool permissions or external writes are model-controlled. */
export async function runResearchGraph(opts: ResearchGraphOptions): Promise<ResearchEvidence> {
  opts.signal.throwIfAborted();
  if (!opts.query.trim()) return { sources: [], outcome: "insufficient", searches: 0, gaps: ["Empty research question"] };
  const ctl = new AbortController();
  const signal = AbortSignal.any([opts.signal, ctl.signal, AbortSignal.timeout(Math.min(opts.budgetMs ?? 22_000, 22_000))]);
  let latest: ResearchEvidence = { sources: [], searches: 0, outcome: "not_assessed", gaps: [] };
  const stage = (node: ResearchStage["node"], state: typeof State.State) => {
    signal.throwIfAborted();
    latest = { sources: state.sources, searches: state.searches, outcome: state.outcome, gaps: state.gaps };
    opts.onStage?.({ node, searches: state.searches, sources: state.sources.length, outcome: state.outcome });
  };
  const graph = new StateGraph(State)
    .addNode("retrieve", async (state) => {
      stage("retrieve", state);
      const queries = opts.deep && state.searches === 0
        ? [state.query, `${state.query.slice(0, 280)} primary sources evidence limitations ${new Date().toISOString().slice(0, 10)}`]
        : [state.query];
      const selected = queries.filter(q => !state.queries.includes(keyOf(q))).slice(0, RESEARCH_SEARCH_LIMIT - state.searches);
      // Reserve the entire batch before starting it; results cannot start extra searches.
      const next = { ...state, searches: state.searches + selected.length, queries: [...state.queries, ...selected.map(keyOf)] };
      stage("retrieve", next);
      const partial = new Map<number, EvidenceSource[]>();
      const hits = await Promise.all(selected.map(async (query, i) => {
        try {
          const pending = state.searches === 0 && i === 0 && opts.initialSources ? opts.initialSources : opts.search(query, signal);
          const found = await withAbort(pending, signal);
          signal.throwIfAborted();
          const ranked = opts.rank(found);
          partial.set(i, ranked);
          const available = opts.rank([...state.sources, ...[...partial.entries()].sort(([a], [b]) => a - b).flatMap(([, sources]) => sources)]);
          stage("retrieve", { ...next, sources: available, outcome: "not_assessed" });
          return ranked;
        } catch { signal.throwIfAborted(); return []; }
      }));
      signal.throwIfAborted();
      const sources = opts.rank([...state.sources, ...hits.flat()]);
      const outcome: EvidenceOutcome = sources.length ? "not_assessed" : "insufficient";
      const updated = { ...next, sources, outcome };
      stage("retrieve", updated);
      if (sources.length) opts.onSources?.(sources);
      return updated;
    })
    .addNode("assess", async (state) => {
      stage("assess", state);
      if (!state.sources.length) return { outcome: "insufficient" as const, gaps: ["No usable sources were retrieved"] };
      try {
        const raw = await withAbort(opts.assess(state.sources, signal), signal);
        signal.throwIfAborted();
        const parsed = assessment.safeParse(JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "").trim()));
        if (!parsed.success) return { outcome: "unavailable" as const, gaps: ["Evidence assessment returned an invalid response"] };
        const query = parsed.data.search?.trim();
        const gaps = parsed.data.gaps ?? (query ? ["An additional factual lookup was requested"] : []);
        // A model may request one targeted lookup, never change the tool budget or repeat a query.
        if (query && !state.queries.includes(keyOf(query)) && state.searches < RESEARCH_SEARCH_LIMIT) return { query, outcome: "insufficient" as const, gaps };
        return { outcome: query || gaps.length ? "insufficient" as const : "assessed" as const, gaps };
      } catch { signal.throwIfAborted(); return { outcome: "unavailable" as const, gaps: ["Evidence assessment did not complete"] }; }
    })
    .addNode("finalize", (state) => { stage("finalize", state); return state; })
    .addEdge(START, "retrieve")
    .addConditionalEdges("retrieve", state => opts.deep || state.searches >= RESEARCH_SEARCH_LIMIT ? "finalize" : "assess")
    .addConditionalEdges("assess", state => state.outcome === "insufficient" && state.sources.length > 0 && !state.queries.includes(keyOf(state.query)) && state.searches < RESEARCH_SEARCH_LIMIT ? "retrieve" : "finalize")
    .addEdge("finalize", END)
    .compile();
  try {
    const result = await withAbort(graph.invoke({ query: opts.query.slice(0, 380), queries: [], sources: [], searches: 0, outcome: "not_assessed", gaps: [] }, { signal, recursionLimit: 8 }), signal);
    return { sources: result.sources, searches: result.searches, outcome: result.outcome, gaps: result.gaps };
  } catch {
    opts.signal.throwIfAborted();
    return { ...latest, outcome: "unavailable", gaps: [...latest.gaps, "Research did not finish within its execution budget"] };
  } finally { ctl.abort(); }
}