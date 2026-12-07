/** AI diagnosis for one bug issue: plain-language cause, impact and fix, saved on the issue. */
export type Diagnosis = { summary: string; likelyCause: string; userImpact: string; fix: string; severity: string; confidence: string };

const PROMPT = `You are a senior site-reliability engineer for AURA, a multilingual (Telugu/English) AI assistant web app built with TanStack Start on Cloudflare Workers, a Postgres database, Gemini Live voice, a multi-provider AI chat fleet, MAX background research tasks, Meetings and payments.
Diagnose the issue below from the evidence only. Do not invent files, functions or facts that the evidence does not show; when the evidence is thin, say what to check next and set confidence to "low".
Reply with JSON only: {"summary": one sentence for a non-technical owner, "likelyCause": the most probable technical cause, "userImpact": who is affected and how, "fix": concrete next steps in order, "severity": "low"|"medium"|"high"|"critical", "confidence": "low"|"medium"|"high"}`;

export function parseDiagnosis(text: string): Diagnosis | null {
  const m = /\{[\s\S]*\}/.exec(text);
  if (!m) return null;
  try {
    const d = JSON.parse(m[0]) as Record<string, unknown>;
    const s = (k: string) => (typeof d[k] === "string" ? (d[k] as string).slice(0, 1200) : "");
    if (!s("summary") || !s("fix")) return null;
    return { summary: s("summary"), likelyCause: s("likelyCause"), userImpact: s("userImpact"), fix: s("fix"), severity: s("severity") || "medium", confidence: s("confidence") || "low" };
  } catch {
    return null;
  }
}

export async function diagnoseIssue(id: string): Promise<Diagnosis> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: issue } = await supabaseAdmin.from("aura_bug_issues").select("*").eq("id", id).maybeSingle();
  if (!issue) throw new Error("Issue not found");
  const { data: recent } = await supabaseAdmin.from("aura_error_logs").select("message,route,source,created_at").eq("fingerprint", issue.fingerprint).order("created_at", { ascending: false }).limit(8);
  const evidence = [
    `Title: ${issue.title}`,
    `Category: ${issue.category} · source: ${issue.source} · status: ${issue.status} · current severity: ${issue.severity}`,
    `Occurrences: ${issue.occurrences} · people affected: ${issue.user_count} · first seen ${issue.first_seen} · last seen ${issue.last_seen}`,
    `Screen/route: ${issue.last_route ?? "-"}`,
    `Latest message: ${issue.sample_message ?? "-"}`,
    `Stack or detail:\n${(issue.sample_stack ?? "-").slice(0, 2500)}`,
    `Recent occurrences:\n${(recent ?? []).map((r) => `- ${r.created_at} ${r.source} ${r.route ?? ""}: ${r.message}`).join("\n")}`,
  ].join("\n");
  const { fleetStream } = await import("@/lib/auraFleet.server");
  let out = "";
  for await (const piece of fleetStream({ messages: [{ role: "system", content: PROMPT }, { role: "user", content: evidence }], maxTokens: 2500, signal: AbortSignal.timeout(50_000), tier: "ultra", task: "reasoning", jsonOutput: true })) out += piece;
  const diagnosis = parseDiagnosis(out);
  if (!diagnosis) {
    console.warn("[bug-diagnose] unreadable reply", out.length, out.slice(0, 200));
    throw new Error("The AI reply could not be read. Try again.");
  }
  await supabaseAdmin.from("aura_bug_issues").update({ ai_diagnosis: diagnosis, diagnosed_at: new Date().toISOString() }).eq("id", id);
  return diagnosis;
}
