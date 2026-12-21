/**
 * Runs Sky Cloud's second mind on the owner's own model keys: planning and careful answers on the
 * operator ladder, code on the dedicated coding key (never the chat key), web search through Tavily
 * with the keyless engines as backup.
 */
import { coderLLM, operatorLLM, visionLook } from "@/lib/operatorBrain.server";
import { tavilySearch } from "@/lib/tavily.server";
import { webSearch } from "@/lib/websearch.server";
import { SKY_BRAIN, parseDecision, brainPrompt, cleanCode, parseVerdict, planSteps, planText, searchUrl, type SkyBrainReply, type SkyBrainRequest } from "./skyBrain";

type Page = { title: string; url: string; text: string };

/** The pages a question is answered from: one per site, the fullest text each source gave. */
async function findPages(question: string, signal: AbortSignal): Promise<Page[]> {
  const hits = await tavilySearch(question, 6, signal);
  let pages: Page[] = hits.map((h) => ({ title: h.title, url: h.url, text: (h.raw ?? h.snippet).slice(0, 6000) }));
  if (!pages.length) pages = (await webSearch(question, 6).catch(() => [])).map((r) => ({ title: r.title, url: r.url, text: r.snippet.slice(0, 1200) }));
  const seen = new Set<string>();
  return pages.filter((p) => {
    let host = "";
    try { host = new URL(p.url).hostname.replace(/^www\./, ""); } catch { return false; }
    if (!p.text.trim() || seen.has(host)) return false;
    seen.add(host);
    return true;
  }).slice(0, 5);
}

export async function runSkyBrain(req: SkyBrainRequest, signal: AbortSignal): Promise<SkyBrainReply> {
  const budgetMs = SKY_BRAIN.budget[req.kind];
  try {
    if (req.kind === "research") {
      const pages = await findPages(req.ask, signal);
      if (!pages.length) return { ok: false, error: `The web search gave nothing just now. Search in the browser instead: open_url ${searchUrl(req.ask)} and read the page.` };
      const p = brainPrompt(req, pages);
      const text = await operatorLLM("compose", p.system, p.user, { abortSignal: signal, budgetMs, maxTokens: 1400 });
      return { ok: true, text: text.trim(), sources: pages.map((s) => ({ title: s.title.slice(0, 160), url: s.url })) };
    }
    const p = brainPrompt(req);
    if (req.kind === "next") {
      const options = { abortSignal: signal, budgetMs, maxTokens: 1600 };
      const decision = parseDecision(req.image ? await visionLook(req.image, p.system, p.user, options) : await operatorLLM("plan", p.system, p.user, options));
      return decision ? { ok: true, text: decision.status === "act" ? "Next action batch" : decision.status === "done" ? decision.proof : decision.status === "think" ? "Delegated thinking" : decision.reason, decision } : { ok: false, error: "The task planner returned an invalid decision. No actions were executed." };
    }
    if (req.kind === "plan") {
      const steps = planSteps(await operatorLLM("plan", p.system, p.user, { abortSignal: signal, budgetMs, maxTokens: 1100 }));
      if (!steps.length) return { ok: false, error: "No plan came back. Work it out one step at a time from the screen." };
      return { ok: true, text: planText(steps), steps };
    }
    if (req.kind === "review") {
      const verdict = parseVerdict(await operatorLLM("plan", p.system, p.user, { abortSignal: signal, budgetMs, maxTokens: 400 }));
      return verdict ? { ok: true, text: verdict.ok ? "The record shows the task is done." : verdict.missing, verdict } : { ok: false, error: "The reviewer's answer could not be read." };
    }
    if (req.kind === "code") {
      const code = cleanCode(await coderLLM(p.system, p.user, { abortSignal: signal, budgetMs, maxTokens: 12_000 }));
      return code.trim() ? { ok: true, text: code } : { ok: false, error: "No code came back. Ask again, saying exactly what the file must do." };
    }
    const text = await operatorLLM("compose", p.system, p.user, { abortSignal: signal, budgetMs, maxTokens: 3000 });
    return { ok: true, text: text.trim() };
  } catch (e) {
    if (signal.aborted) return { ok: false, error: "That took too long and was stopped. Ask for something smaller, or go on without it." };
    const m = e instanceof Error ? e.message : "";
    console.warn(`[sky-brain] ${req.kind} failed: ${m.slice(0, 160)}`);
    return { ok: false, error: /coding agent is unavailable/i.test(m) ? "The code writer is not available right now. Tell the user in one short sentence and offer to try again in a minute." : /cut off/i.test(m) ? "The answer was too long and got cut off. Ask for it in smaller parts." : "The stronger mind is busy right now. Carry on by yourself, or try once more in a moment." };
  }
}
