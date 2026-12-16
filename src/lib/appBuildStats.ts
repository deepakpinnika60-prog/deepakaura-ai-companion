/** Pure summaries for the admin App Builder tab: build history and coding-engine record. No request text is ever involved. */
export type BuildRow = { created_at: string; kind: string; outcome: string; duration_ms: number; repaired: boolean; issues: number; prompt_chars: number; app_chars: number; error: string | null };
export type EngineRow = { created_at: string; provider: string; model: string; task: string; outcome: string; total_ms: number | null };

const median = (values: number[]) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] ?? 0 : Math.round(((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2);
};

export function summarizeBuilds(rows: BuildRow[]) {
  const count = (outcome: string) => rows.filter(r => r.outcome === outcome).length;
  const ok = count("ok"), issues = count("issues"), failed = count("failed"), stopped = count("stopped");
  // A build the person stopped themselves says nothing about the builder, so it is left out of the rate.
  const judged = ok + issues + failed;
  const delivered = rows.filter(r => r.outcome === "ok" || r.outcome === "issues");
  const reasons = new Map<string, number>();
  for (const r of rows) if (r.outcome === "failed") { const key = (r.error ?? "Unknown error").slice(0, 160); reasons.set(key, (reasons.get(key) ?? 0) + 1); }
  return {
    total: rows.length, ok, issues, failed, stopped,
    successRate: judged ? Math.round(((ok + issues) / judged) * 100) : null,
    cleanRate: judged ? Math.round((ok / judged) * 100) : null,
    repaired: rows.filter(r => r.repaired).length,
    medianSeconds: Math.round(median(delivered.map(r => r.duration_ms)) / 1000),
    medianAppChars: median(delivered.map(r => r.app_chars)),
    topErrors: [...reasons].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([error, n]) => ({ error, n })),
  };
}

export function summarizeEngines(rows: EngineRow[]) {
  const groups = new Map<string, { provider: string; model: string; task: string; ok: number; bad: number; times: number[]; last: string; lastOutcome: string }>();
  for (const r of rows) {
    const key = `${r.task}|${r.provider}|${r.model}`;
    const g = groups.get(key) ?? { provider: r.provider, model: r.model, task: r.task, ok: 0, bad: 0, times: [], last: "", lastOutcome: "" };
    const good = r.outcome === "ok" || r.outcome === "resumed";
    if (good) { g.ok++; if (typeof r.total_ms === "number") g.times.push(r.total_ms); } else g.bad++;
    if (r.created_at > g.last) { g.last = r.created_at; g.lastOutcome = r.outcome; }
    groups.set(key, g);
  }
  return [...groups.values()]
    .map(({ times, ...g }) => ({ ...g, rate: Math.round((g.ok / (g.ok + g.bad)) * 100), medianSeconds: Math.round(median(times) / 100) / 10 }))
    .sort((a, b) => a.task.localeCompare(b.task) || b.ok + b.bad - (a.ok + a.bad));
}
