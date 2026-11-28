/**
 * MAX does a website job itself on the cloud browser: open, read, fill, click, verify, recover.
 * It stops (never presses) at final submit/pay/book and at password/OTP — those stay in the approval queue.
 */
import { parseAction, formState, unfilledFields, pageFingerprint, type OpPage } from "@/lib/operatorCore";
import { judgeAction, proofOf } from "@/lib/maxWebExec";

const PLANNER = `You are AURA MAX doing a website job for the user. Each turn you get the JOB, HISTORY and the CURRENT PAGE (text, numbered ELEMENTS, form state).
Return ONLY JSON: {"thought":"short","action":"open|click|type|fill|select|scroll|back|done", ...}
open {"url"}, click {"index"}, type {"index","text","enter"}, fill {"fields":[{"index","text"}]}, select {"index","text"}, done {"text":"what was done + evidence"}.
Fill every field the job gives. Never invent personal data. If the next needed press is the final Submit/Pay/Book, reply done and say it is ready for the user's approval.`;

export type WebRun = { status: "done" | "waiting" | "unverified" | "failed"; summary: string; url: string; proof?: string; resume?: { endpoint: string; url: string; history: string[]; secret?: boolean } };

export async function runWebJob(job: string, maxSteps = 8): Promise<WebRun> {
  const cb = await import("@/lib/cloudBrowser.server");
  if (!cb.hasCloudBrowser()) return { status: "failed", summary: "The cloud browser is not set up, so this stays in your approval list.", url: "" };
  const { operatorLLM } = await import("@/lib/operatorBrain.server");
  const first = job.match(/https?:\/\/[^\s)]+/)?.[0] ?? `https://duckduckgo.com/html/?q=${encodeURIComponent(job.slice(0, 120))}`;
  let step = await cb.browserOpen(first);
  let ep = step.endpoint; let page: OpPage = step.page; let jar = step.jar ?? [];
  const history: string[] = [`opened ${first}`]; const seen: string[] = [];
  let result: WebRun = { status: "failed", summary: "Ran out of steps.", url: page.url };
  try {
    for (let n = 0; n < maxSteps; n++) {
      const els = JSON.stringify(page.els.slice(0, 80).map((e) => ({ i: e.i, tag: e.tag, type: e.type, t: e.t, l: e.l, v: e.v })));
      const raw = await operatorLLM("plan", PLANNER, `JOB: ${job}\nHISTORY:\n${history.slice(-12).join("\n")}\nCURRENT PAGE: ${page.url}\n${page.title}\nTEXT: ${page.text.slice(0, 2500)}\nFORM: ${formState(page.els)}\nELEMENTS: ${els.slice(0, 5000)}`, { maxWaitMs: 15_000 }).catch(() => "");
      const a = parseAction(raw);
      if (a.invalid) { history.push("reply unreadable — asked again"); continue; }
      if (a.action === "done") { const proof = proofOf(page.text) ?? undefined; const wait = /approv|ready/i.test(a.text ?? "");
        // "Done" only with proof on the page (confirmation words / reference number); otherwise the user checks it.
        if (!wait && !proof) { result = { status: "unverified", summary: `${a.text ?? "Finished"} — but the page shows no confirmation, so please check it.`, url: page.url, resume: { endpoint: ep, url: page.url, history: history.slice(-12) } }; break; }
        result = { status: wait ? "waiting" : "done", summary: a.text ?? "Finished.", url: page.url, ...(proof ? { proof } : {}), ...(wait ? { resume: { endpoint: ep, url: page.url, history: history.slice(-12) } } : {}) }; break; }
      const v = judgeAction(a, page);
      if (v === "stop-approval") { result = { status: "waiting", summary: "Everything is filled; the final button needs your approval.", url: page.url, resume: { endpoint: ep, url: page.url, history: history.slice(-12) } }; break; }
      if (v === "stop-secret") { result = { status: "waiting", summary: "The site asks for a password/OTP — please take control for that part.", url: page.url, resume: { endpoint: ep, url: page.url, history: history.slice(-12), secret: true } }; break; }
      if (v === "bad") { history.push(`${a.action} not allowed here`); continue; }
      try {
        if (a.action === "open" && a.url && cb.isPublicUrl(a.url)) step = await cb.browserOpen(a.url, ep);
        else if (a.action === "click") step = await cb.browserClick(ep, a.index ?? -1).catch(() => cb.browserClickAlt(ep, a.index ?? -1)); // self-heal: alternate click
        else if (a.action === "type") step = await cb.browserType(ep, a.index ?? -1, a.text ?? "", !!a.enter);
        else if (a.action === "select") step = await cb.browserSelect(ep, a.index ?? -1, a.text ?? "");
        else if (a.action === "fill") {
          const want = a.fields ?? []; step = await cb.browserFill(ep, want);
          const miss = unfilledFields(want, step.page); if (miss.length) history.push(`still empty after fill: ${miss.join(", ")}`);
        } else if (a.action === "scroll") step = await cb.browserScript(ep, "window.scrollBy(0, innerHeight*0.8); return 'ok';");
        else if (a.action === "back") step = await cb.browserScript(ep, "history.back(); return 'ok';");
        else continue;
        ep = step.endpoint; page = step.page; if (step.jar?.length) jar = step.jar;
        history.push(`${a.action}${a.index !== undefined ? ` #${a.index}` : ""} ok → ${page.url}`);
        const fp = pageFingerprint(page); if (seen.filter((s) => s === fp).length >= 2) history.push("page did not change — try another way"); seen.push(fp);
      } catch (e) {
        if (cb.isDeadSession(e)) { step = await cb.browserRevive(page.url || first, jar); ep = step.endpoint; page = step.page; history.push("browser restarted with same cookies"); }
        else history.push(`${a.action} failed: ${(e instanceof Error ? e.message : "error").slice(0, 80)}`);
      }
    }
  } finally { if (!result.resume) await cb.browserClose(ep).catch(() => {}); } // a waiting job keeps its browser so the user resumes the same page
  return result;
}
