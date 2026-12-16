/**
 * Runs one saved routine with nobody watching (scheduled check-ins).
 * Read-only on purpose: search + read public pages, no clicking, no forms, no sign-ins —
 * nothing irreversible can happen while the user is away, and no cloud-browser slot is used.
 */
import { keepConversationScript } from "./scriptDrift";
import { fenceWidgets, parseAction } from "@/lib/operatorCore";

const MAX_STEPS = 6;
const BUDGET_MS = 75_000;

const PLANNER = `You are AURA Operator running a SCHEDULED routine for the user while they are away. You can only research: no clicking, typing, forms, logins or purchases.
Each turn you get the GOAL, TODAY (India date/time), HISTORY, NOTES and the CURRENT PAGE.
Return ONLY one JSON object: {"thought":"short","action":"search|read|open|note|done", ...}
- search: {"query":"..."} (add today's date/city to queries when the goal is about news, prices, rates or weather)
- read: {"urls":["https://..",".."]} up to 4 pages at once; their text becomes NOTES.
- open: {"url":"https://..."}
- note: {"note":"exact facts with numbers, units, dates"}
- done: {"text":"one line"} once NOTES hold fresh facts for the goal.
Prefer official / big Indian sources. Be quick: usually search → read → done.`;

const COMPOSER = `You are AURA writing a scheduled routine update from NOTES only (never invent numbers, prices or dates; say what couldn't be found).
Start with a one-line headline answer. Then 3-6 tight bullets with the key facts (numbers, changes, times). Same language style as the GOAL (Telugu / Tenglish / English).
If 2+ numbers are compared, you may add ONE \`\`\`aura-ui block with {"type":"kpi","title":"...","items":[{"label":"...","value":"...","delta":"...","trend":"up|down|flat"}]}.
End with a "Sources" line of up to 3 markdown links using only real https URLs from NOTES.`;

async function llm(system: string, user: string, kind: "plan" | "compose") {
  const { operatorLLM } = await import("@/lib/operatorBrain.server");
  return operatorLLM(kind, system, user, { maxWaitMs: 15_000 });
}

export async function runRoutine(goal: string): Promise<string> {
  const cb = await import("@/lib/cloudBrowser.server");
  const { webSearch } = await import("@/lib/websearch.server");
  const started = Date.now();
  const today = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "full", timeStyle: "short" });
  const history: string[] = [];
  const notes: string[] = [];
  const addNote = (n: string) => { if (n.trim()) notes.push(n.slice(0, 1800)); if (notes.length > 10) notes.shift(); };
  let page = null as null | { url: string; title: string; text: string; els: { i: number; t?: string; href?: string }[] };

  for (let n = 0; n < MAX_STEPS && Date.now() - started < BUDGET_MS; n++) {
    const els = page ? JSON.stringify(page.els.slice(0, 40).map((e) => ({ i: e.i, t: e.t, href: e.href }))).slice(0, 3500) : "";
    const prompt = `GOAL: ${goal}\nTODAY: ${today}\nHISTORY:\n${history.join("\n") || "(none)"}\nNOTES:\n${notes.map((x) => x.slice(0, 600)).join("\n---\n") || "(none)"}\nCURRENT PAGE:\n${page ? `URL: ${page.url}\nTEXT: ${page.text.slice(0, 2500)}\nLINKS: ${els}` : "(none — start with search)"}`;
    let raw = "";
    try { raw = await llm(PLANNER, prompt, "plan"); } catch { raw = ""; }
    const a = parseAction(raw);
    if (a.invalid || a.action === "done") break;
    try {
      if (a.action === "search") {
        const q = String(a.query ?? goal).slice(0, 200);
        let rs = await cb.yahooSearch(q, 8);
        if (rs.length < 3) rs = [...rs, ...(await webSearch(q, 8))].slice(0, 8);
        page = { url: `search:${q}`, title: q, text: rs.map((r, i) => `[${i}] ${r.title} — ${r.snippet}`).join("\n"), els: rs.map((r, i) => ({ i, t: r.title, href: r.url })) };
        history.push(`searched "${q}" (${rs.length})`);
        // Nobody is watching, so skip a round-trip: read the top real pages straight away.
        if (notes.length < 3) {
          const top = rs.map((r) => r.url).filter((u) => cb.isPublicUrl(u) && !/news\.google\.|bing\.com\/news|\/rss\//.test(u)).slice(0, 3);
          const got = await Promise.allSettled(top.map((u) => cb.readPage(u, 8000)));
          got.forEach((g) => { if (g.status === "fulfilled" && g.value.text.length > 200) addNote(`SOURCE ${g.value.url}\n${g.value.title}\n${g.value.text.slice(0, 1600)}`); });
          history.push(`auto-read ${top.length} top results`);
        }
      } else if (a.action === "read") {
        const urls = (a.urls ?? (a.url ? [a.url] : [])).map(String).filter((u) => cb.isPublicUrl(u)).slice(0, 4);
        const got = await Promise.allSettled(urls.map((u) => cb.readPage(u, 8000)));
        got.forEach((g, k) => addNote(g.status === "fulfilled" ? `SOURCE ${g.value.url}\n${g.value.title}\n${g.value.text.slice(0, 1600)}` : `SOURCE ${urls[k]} could not be read.`));
        history.push(`read ${urls.length} pages`);
      } else if (a.action === "open") {
        const url = String(a.url ?? page?.els.find((e) => e.i === a.index)?.href ?? "");
        if (!cb.isPublicUrl(url)) { history.push("invalid url"); continue; }
        const p = await cb.readPage(url, 8000);
        page = { url: p.url, title: p.title, text: p.text, els: p.els };
        addNote(`SOURCE ${p.url}\n${p.title}\n${p.text.slice(0, 1600)}`);
        history.push(`opened ${url}`);
      } else if (a.action === "note") {
        addNote(`${page?.url.startsWith("http") ? `SOURCE ${page.url}\n` : ""}${String(a.note ?? "")}`);
        history.push("noted");
      } else {
        history.push(`${a.action} is not allowed in a scheduled routine`);
      }
    } catch (e) {
      history.push(`${a.action} failed: ${e instanceof Error ? e.message.slice(0, 80) : "error"}`);
    }
  }
  if (!notes.length && page) addNote(`SOURCE ${page.url}\n${page.text.slice(0, 2500)}`);
  if (!notes.length) throw new Error("Couldn't reach any sources this time.");
  const final = await llm(COMPOSER, `GOAL: ${goal}\nTODAY: ${today}\nNOTES:\n${notes.join("\n---\n")}`, "compose");
  return fenceWidgets(keepConversationScript(final, [goal], notes)).slice(0, 6000);
}
