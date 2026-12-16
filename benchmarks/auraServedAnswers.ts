// Records REAL answers from the running AURA chat route for a small held-out sample.
// This spends provider quota: run it only with the owner's go-ahead. Never imported by the app.
// Usage: bun benchmarks/auraServedAnswers.ts --base=http://localhost:8080 --out=/tmp/served.jsonl [--limit=20]
// Optional AURA_EVAL_TOKEN (a signed-in session token) uses the signed-in path; without it the guest path is used.
import { writeFileSync } from "node:fs";
import { buildAnswerCases, gradeAnswer, type AnswerCase } from "../src/lib/answerBenchmark/answerBenchmark";

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const base = arg("base");
const out = arg("out");
if (!base || !out) throw new Error("Use --base=<app url> --out=<file.jsonl>.");
const limit = Math.min(60, Math.max(1, Number(arg("limit") ?? 20)));
const token = process.env["AURA_EVAL_TOKEN"];

// Round-robin over categories that need a generated answer (no supplied context, no local calculator).
const ORDER = ["telugu-fluency", "coding", "tanglish-naturalness", "word-problem", "hallucination-resistance", "instruction-following", "empathy", "age-reasoning", "hindi", "kinship", "unnecessary-refusal", "identity-boundary", "idiom-cultural", "followup-context", "correction-handling", "language-continuity", "response-length", "script-purity"];
const pools = ORDER.map((category) => buildAnswerCases().filter((c) => c.category === category && !c.context));
const sample: AnswerCase[] = [];
// --ids=a,b,c pins exact cases so a before/after comparison asks the same questions.
const ids = arg("ids")?.split(",").map((s) => s.trim()).filter(Boolean);
if (ids?.length) for (const id of ids.slice(0, limit)) { const c = buildAnswerCases().find((x) => x.id === id); if (!c) throw new Error(`Unknown case ${id}`); sample.push(c); }
else for (let round = 0; sample.length < limit && pools.some((p) => p[round]); round++) for (const pool of pools) { const c = pool[round]; if (c && sample.length < limit) sample.push(c); }

type Row = { id: string; category: string; grader: string; prompt: string; status: number; served: boolean; reply: string; provider: string | null; model: string | null; ms: number; autoPass: boolean | null; failed: string[]; needsHumanReview: boolean };
const rows: Row[] = [];
for (const c of sample) {
  const started = Date.now();
  let status = 0, reply = "", provider: string | null = null, model: string | null = null;
  try {
    const res = await fetch(`${base}/api/jarvis-chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ messages: [...(c.history ?? []), { role: "user", content: c.prompt }], grounding: false }),
      signal: AbortSignal.timeout(90_000),
    });
    status = res.status;
    const body = (await res.json().catch(() => ({}))) as { reply?: string; provider?: string; model?: string };
    if (res.ok) { reply = (body.reply ?? "").trim(); provider = body.provider ?? null; model = body.model ?? null; }
  } catch { status = -1; }
  const served = status === 200 && reply.length > 0;
  const grade = served ? gradeAnswer(c, reply) : null;
  rows.push({ id: c.id, category: c.category, grader: c.grader, prompt: c.prompt, status, served, reply, provider, model, ms: Date.now() - started,
    autoPass: grade ? grade.pass : null, failed: grade ? grade.failed : [], needsHumanReview: grade ? grade.needsHumanReview : true });
  if (status === 429) break; // daily allowance reached: stop instead of hammering the route
}
writeFileSync(out, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
const served = rows.filter((r) => r.served);
console.log(JSON.stringify({
  scope: "Real generated answers from the serving path. Automatic checks are format/keyword proxies; rubric-assisted cases are NOT quality proof until a person reviews them.",
  path: token ? "signed-in" : "guest (AURA Lite, no web research)", requested: sample.length, attempted: rows.length, served: served.length,
  notServed: rows.filter((r) => !r.served).map((r) => ({ id: r.id, status: r.status })),
  autoChecksPassed: served.filter((r) => r.autoPass).length, autoChecksFailed: served.filter((r) => r.autoPass === false).map((r) => ({ id: r.id, failed: r.failed })),
  needsHumanReview: served.filter((r) => r.needsHumanReview).length,
  providers: [...new Set(served.map((r) => `${r.provider}/${r.model}`))],
}, null, 2));
