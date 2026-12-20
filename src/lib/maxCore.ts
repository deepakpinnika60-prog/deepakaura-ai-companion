/** MAX: pure planning/step logic shared by the engine, the page and tests (no I/O here). */
import { excludesWebResearch } from "./auraRequestPolicy";
export type MaxRole = "lead" | "researcher" | "app" | "analyst" | "coder" | "writer" | "reviewer";
export type MaxStatus = "queued" | "running" | "done" | "failed" | "cancelled";
export type MaxStep = { id: string; role: MaxRole; title: string; brief: string; status: "pending" | "done" | "failed"; attempts: number; output?: string; query?: string; code?: string; app?: string };
/** A chart or file MAX made on its cloud computer, kept in private per-user storage. */
export type MaxArtifact = { name: string; path: string; mime: string; size: number; step: string };
/** An instruction the user sent while the task was running ("change direction"). */
export type MaxNote = { at: string; text: string };
/** A file the user attached for MAX to work on. */
export type MaxInput = { name: string; path: string; mime: string; size: number };
export type MaxRepeat = "daily" | "weekly";
export const MAX_INPUTS = 3;
export const MAX_INPUT_BYTES = 10 * 1024 * 1024;
export const MAX_PARALLEL_RESEARCH = 3;
export type MaxLog = { at: string; role: MaxRole; text: string };

export const MAX_GOAL_MIN = 8;
export const MAX_GOAL_MAX = 2000;
/** Hard ceiling of engine ticks per task so a misbehaving plan can never run forever. */
export const MAX_TICKS = 44;
export const MAX_ACTIVE_PER_USER = 3;
export const STEP_RETRIES = 2;
export const MAX_WORK_STEPS = 12;
const WORK_ROLES: MaxRole[] = ["researcher", "app", "analyst", "coder", "writer"];
/** Steps that only read (web or the user's connected apps) and can run side by side. */
const READ_ROLES: MaxRole[] = ["researcher", "app"];

export const ROLE_LABEL: Record<MaxRole, string> = {
  lead: "Lead", researcher: "Researcher", app: "Your app", analyst: "Analyst", coder: "Computer", writer: "Writer", reviewer: "Reviewer",
};

export const isActive = (s: string) => s === "queued" || s === "running";

/** Work only a computer can do: running code, working something out exactly, or producing a file. Things the goal rules out do not count. */
const COMPUTER_WORK = /\b(python|javascript|script|code|program|algorithm|run|execute|compute|calculat\w*|simulat\w*|csv|xlsx?|excel|spreadsheet|chart|graph|plot|pdf|docx|pptx|zip|json|save\s+(it|them|this|the\s+\w+)?\s*(to|as|in|into)|data\s+file)\b|కోడ్|ప్రోగ్రామ్|कोड|प्रोग्राम/i;
export function needsComputer(goal: string): boolean {
  const ask = goal.replace(/(?:^|[.!?;]\s*)\s*(?:no|without|do not|don't|dont|skip|avoid)\s+[^.!?;]*/gi, " ");
  return COMPUTER_WORK.test(ask);
}

/** Turns the Lead's JSON into a safe plan: 1-7 work steps, always closed by one Reviewer step.
 * Without a cloud computer, code steps become Analyst steps so the plan still finishes. */
export function parsePlan(raw: string, goal: string, opts: { computer?: boolean; inputs?: boolean; apps?: string[] } = {}): MaxStep[] {
  let items: { role?: unknown; title?: unknown; brief?: unknown; query?: unknown; app?: unknown }[] = [];
  const appName = (v: unknown) => (opts.apps ?? []).find((a) => a.toLowerCase() === String(v ?? "").trim().toLowerCase());
  const m = raw.match(/\[[\s\S]*\]/);
  if (m) { try { const v = JSON.parse(m[0]); if (Array.isArray(v)) items = v; } catch { items = []; } }
  const work = items
    .map((x) => ({ role: String(x?.role ?? "").toLowerCase() as MaxRole, title: String(x?.title ?? "").trim(), brief: String(x?.brief ?? x?.title ?? "").trim(), query: String(x?.query ?? "").trim(), app: appName(x?.app) }))
    .filter((x) => WORK_ROLES.includes(x.role) && x.title.length > 1)
    .map((x) => (x.role === "coder" && !opts.computer ? { ...x, role: "analyst" as MaxRole } : x))
    // An app step needs one of the user's connected apps; otherwise it becomes web research.
    .map((x) => (x.role === "app" && !x.app ? { ...x, role: "researcher" as MaxRole } : x))
    .slice(0, MAX_WORK_STEPS);
  if (excludesWebResearch(goal)) {
    // A model cannot re-enable a web tool that the user explicitly excluded.
    for (const step of work) if (step.role === "researcher") step.role = "analyst";
  }
  const steps: { role: MaxRole; title: string; brief: string; query?: string; app?: string }[] = work.length ? work : [
    ...(excludesWebResearch(goal) ? [] : [{ role: "researcher" as MaxRole, title: "Research the goal", brief: goal, query: "" }]),
    // No plan came back, but the goal asks for code to be run or a file to be made: that is still done on the
    // computer, never written up as if it had been.
    ...(opts.computer && needsComputer(goal) ? [{ role: "coder" as MaxRole, title: "Do the work on the cloud computer", brief: `Write and run Python that does exactly what the goal asks, save every file it asks for, and print the results: ${goal}` }] : []),
    { role: "writer" as MaxRole, title: "Draft the deliverable", brief: `Write the complete deliverable for: ${goal}` },
  ];
  // Attached files are only readable on the computer, so make sure one step opens them first.
  if (opts.inputs && opts.computer && !steps.some((s) => s.role === "coder")) {
    steps.unshift({ role: "coder", title: "Read and analyse your files", brief: `Open every attached file, summarise what is inside and compute what the goal needs: ${goal}` });
  }
  if (!steps.some((s) => s.role === "writer")) steps.push({ role: "writer", title: "Draft the deliverable", brief: `Write the complete deliverable for: ${goal}` });
  return [...steps, { role: "reviewer" as MaxRole, title: "Review & final report", brief: "Check every claim against the team's notes, fix gaps, and write the final report." }]
    .map((s, i) => ({
      id: `s${i + 1}`, role: s.role, title: s.title.slice(0, 120), brief: s.brief.slice(0, 600), status: "pending" as const, attempts: 0,
      ...(s.role === "researcher" ? { query: searchQuery(s.query || s.title, goal) } : {}),
      ...(s.role === "app" && s.app ? { app: s.app } : {}),
    }));
}

/** Index of the next step to run, or -1 when every step has finished (done or given up). */
export const nextStepIndex = (plan: MaxStep[]) => plan.findIndex((s) => s.status === "pending");

/** Records a step outcome; a step that keeps failing is given up after STEP_RETRIES so the team moves on. */
export function settleStep(plan: MaxStep[], i: number, outcome: { output: string } | { error: string }): MaxStep[] {
  return plan.map((s, k) => {
    if (k !== i) return s;
    if ("output" in outcome) return { ...s, status: "done", attempts: s.attempts + 1, output: outcome.output };
    const attempts = s.attempts + 1;
    return { ...s, attempts, status: attempts >= STEP_RETRIES ? "failed" : "pending", output: `Couldn't finish: ${outcome.error}` };
  });
}

/** Notes handed to the next teammate: earlier finished outputs, newest last, bounded in size. */
export function teamNotes(plan: MaxStep[], upTo: number, budget = 9000): string {
  const done = plan.slice(0, upTo).filter((s) => s.status === "done" && s.output);
  let out = done.map((s) => `### ${ROLE_LABEL[s.role]} — ${s.title}\n${s.output}`).join("\n\n");
  if (out.length > budget) out = out.slice(out.length - budget);
  return out || "(no notes yet)";
}

/** Best available answer when the Reviewer could not run: the latest finished Writer draft. */
export function fallbackResult(plan: MaxStep[]): string | null {
  const w = [...plan].reverse().find((s) => s.status === "done" && s.role === "writer" && s.output);
  return w?.output ?? null;
}

export function appendLog(log: MaxLog[], role: MaxRole, text: string, at = new Date().toISOString()): MaxLog[] {
  return [...log, { at, role, text: text.slice(0, 300) }].slice(-60);
}

/** Search engines answer short keyword queries far better than long briefs: keep 3-12 words, ≤100 chars. */
export function searchQuery(q: string, goal: string): string {
  const clean = (x: string) => x.replace(/[^\p{L}\p{N}₹$%.\- ]+/gu, " ").replace(/\s+/g, " ").trim();
  let out = clean(q);
  if (out.split(" ").length < 3) out = clean(`${out} ${goal}`);
  return out.split(" ").slice(0, 12).join(" ").slice(0, 100).trim();
}

/** A Reviewer answer that came back cut short must never replace the full Writer draft. */
export function pickFinal(review: string, plan: MaxStep[]): string {
  // Big projects: each Writer made one section; the Reviewer adds the summary and corrections on top.
  const sections = plan.filter((s) => s.role === "writer" && s.status === "done" && s.output).map((s) => s.output!.trim());
  if (sections.length > 1) return `${review.trim()}\n\n---\n\n${sections.join("\n\n---\n\n")}`;
  const draft = fallbackResult(plan);
  if (!draft) return review;
  return review.trim().length < draft.length * 0.5 ? `${review.trim().split("\n")[0]}\n\n${draft}` : review;
}

/** Markdown → Word/PDF document outline (headings, paragraphs, bullets, tables). */
export function mdToDoc(md: string, title: string): { title: string; subtitle?: string; sections: { heading?: string; body?: string; bullets?: string[]; table?: { columns: string[]; rows: string[][] } }[] } {
  const clean = (t: string) => t.replace(/\*\*|__|`/g, "").replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, "$1 ($2)").trim();
  type Sec = { heading?: string; body?: string; bullets?: string[]; table?: { columns: string[]; rows: string[][] } };
  const sections: Sec[] = [];
  let cur: Sec = {}; let docTitle = "";
  const flush = () => { if (cur.heading || cur.body || cur.bullets?.length || cur.table) sections.push(cur); cur = {}; };
  const cells = (l: string) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => clean(c));
  const lines = md.replace(/\r/g, "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const h = l.match(/^#{1,4}\s+(.*)/);
    if (h) { if (!docTitle && /^#\s/.test(l)) { docTitle = clean(h[1]); continue; } flush(); cur.heading = clean(h[1]); continue; }
    if (/^\s*\|.*\|\s*$/.test(l) && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] ?? "")) {
      const columns = cells(l); const rows: string[][] = []; i += 2;
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { rows.push(cells(lines[i])); i++; }
      i--;
      if (cur.table) flush();
      cur.table = { columns, rows }; flush(); continue;
    }
    const b = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/);
    if (b) { (cur.bullets ??= []).push(clean(b[1])); continue; }
    if (l.trim() && !/^-{3,}$/.test(l.trim())) cur.body = cur.body ? `${cur.body}\n${clean(l)}` : clean(l);
  }
  flush();
  return { title: docTitle || title.slice(0, 90), subtitle: "Prepared by AURA MAX", sections: sections.length ? sections : [{ body: clean(md) }] };
}

/** Consecutive pending research steps that can run side by side (parallel sub-agents). */
export function researchBatch(plan: MaxStep[]): number[] {
  const i = nextStepIndex(plan);
  if (i < 0 || !READ_ROLES.includes(plan[i].role)) return i < 0 ? [] : [i];
  const out: number[] = [];
  for (let k = i; k < plan.length && out.length < MAX_PARALLEL_RESEARCH && READ_ROLES.includes(plan[k].role) && plan[k].status === "pending"; k++) out.push(k);
  return out;
}

/** Pulls the "NEXT: a | b | c" suggestion line off the final report. */
export function splitSuggestions(report: string): { report: string; suggestions: string[] } {
  const m = report.match(/\n\s*(?:\*\*)?NEXT(?:\*\*)?\s*:\s*(.+)\s*$/i);
  if (!m) return { report, suggestions: [] };
  const suggestions = m[1].split("|").map((x) => x.replace(/^[\s"'*-]+|[\s"'*]+$/g, "").slice(0, 120)).filter((x) => x.length > 3).slice(0, 3);
  return { report: report.slice(0, m.index).trimEnd(), suggestions };
}

/** When a repeating task should run next. */
export function nextRunAt(repeat: MaxRepeat, from = new Date()): string {
  return new Date(from.getTime() + (repeat === "daily" ? 1 : 7) * 86_400_000).toISOString();
}

/** The user's mid-task instructions, newest last, for every later step to follow. */
export function steerText(notes: MaxNote[]): string {
  if (!notes.length) return "";
  return `\nUSER'S NEW INSTRUCTIONS DURING THE TASK (these override the original plan — follow them):\n${notes.slice(-6).map((n) => `- ${n.text}`).join("\n")}`;
}

export type MaxSource = { title: string; url: string; snippet?: string };
const AD = /(^|\.)(bing\.com\/aclick|doubleclick\.net|googleadservices\.com)|\/aclk\?|[?&](utm_source=ads|gclid=)/i;
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

/** Search hits worth reading: no ads, one page per site, encyclopedias only after real sources. */
export function rankSources<T extends MaxSource>(hits: T[], limit = 6): T[] {
  const seen = new Set<string>();
  const ok = hits.filter((h) => {
    const d = host(h.url);
    if (!d || AD.test(h.url) || seen.has(d)) return false;
    seen.add(d); return true;
  });
  const wiki = (h: T) => /(^|\.)wikipedia\.org$/.test(host(h.url));
  return [...ok.filter((h) => !wiki(h)), ...ok.filter(wiki)].slice(0, limit);
}

/** The parts of a long page that talk about the query (kept in page order), within a size budget. */
export function excerpt(text: string, query: string, max = 1600): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const words = query.toLowerCase().split(/[^\p{L}\p{N}₹$]+/u).filter((w) => w.length > 2);
  const chunks = clean.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map((c) => c.trim()).filter((c) => c.length > 25) ?? [clean];
  const score = (c: string) => { const l = c.toLowerCase(); return words.reduce((n, w) => n + (l.includes(w) ? 1 : 0), 0) + (/[₹$%]|\d{2,}/.test(c) ? 1 : 0); };
  const ranked = chunks.map((c, i) => ({ c, i, s: score(c) })).sort((a, b) => b.s - a.s || a.i - b.i);
  const keep: { c: string; i: number }[] = []; let size = 0;
  for (const r of ranked) { if (size + r.c.length > max) continue; keep.push(r); size += r.c.length + 1; }
  return keep.sort((a, b) => a.i - b.i).map((k) => k.c).join(" ");
}

/** Every distinct https link in a report, for the Sources cards (Markdown links keep their title). */
export function sourceLinks(md: string, limit = 8): MaxSource[] {
  const out: MaxSource[] = []; const seen = new Set<string>();
  for (const m of md.matchAll(/\[([^\]]{1,140})\]\((https:\/\/[^)\s]+)\)|(https:\/\/[^\s)<>"'\]]+)/g)) {
    const url = (m[2] ?? m[3]).replace(/[.,;:]+$/, "");
    const d = host(url); if (!d || seen.has(url)) continue;
    seen.add(url); out.push({ title: (m[1] ?? d).trim(), url });
    if (out.length >= limit) break;
  }
  return out;
}

/** An app step may only use the app's read-only actions: MAX never changes anything in the user's accounts. */
const READ_NAME = /^(get|list|search|read|find|fetch|query|describe|view|show|lookup)[_\-.]?/i;
export const readOnlyTools = <T extends { readOnly?: boolean; name?: string }>(tools: T[]) => tools.filter((t) => t.readOnly === true || (t.readOnly === undefined && READ_NAME.test(t.name ?? "")));

/** Figures worth checking in a report: money, percentages and multi-digit numbers (years are skipped). */
const FIGURE = /(?:₹|rs\.?\s?|\$|€|£)?\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|lakh|lac|crore|cr)\b|\s?%)?/gi;
const SCALE: Record<string, number> = { k: 1e3, lakh: 1e5, lac: 1e5, crore: 1e7, cr: 1e7 };
/** "₹55k", "Rs 55,000" and "55000" all become "55000" so the same figure matches across sites. */
const norm = (f: string) => {
  const n = f.toLowerCase().replace(/rs\.?/g, "").replace(/[\s,₹$€£]/g, "");
  const m = n.match(/^([\d.]+)(k|lakh|lac|crore|cr)$/);
  return m ? String(Math.round(parseFloat(m[1]) * SCALE[m[2]])) : n;
};
export function figures(text: string): string[] {
  const out: string[] = []; const seen = new Set<string>();
  for (const m of text.matchAll(FIGURE)) {
    const raw = m[0].trim(); const n = norm(raw);
    const digits = n.replace(/[^\d]/g, "");
    const money = /[₹$€£]|rs/i.test(raw); const pct = n.endsWith("%");
    if (!digits || seen.has(n)) continue;
    if (!money && !pct && (digits.length < 3 || /^(19|20)\d\d$/.test(n))) continue;
    seen.add(n); out.push(raw);
  }
  return out;
}
export type FactCheck = { total: number; confirmed: number; single: number; computed: number; missing: string[] };

/** Cross-checks every figure in the final report against the research: how many different sites state it.
 * A figure the computer calculated counts as computed; one no source contains is flagged for the user. */
export function factCheck(report: string, plan: MaxStep[], limit = 30): FactCheck {
  const body = report.replace(/\n[^\n]*\bSources?\b[^\n]*$/i, "");
  const bySite = new Map<string, Set<string>>();
  const add = (site: string, text: string) => {
    const set = bySite.get(site) ?? new Set<string>();
    for (const m of text.matchAll(FIGURE)) { const n = norm(m[0]).replace(/%$/, ""); if (n) set.add(n); }
    bySite.set(site, set);
  };
  const computedNums = new Set<string>();
  for (const s of plan) {
    if (s.status !== "done" || !s.output) continue;
    if (s.role === "coder") { for (const m of s.output.matchAll(FIGURE)) computedNums.add(norm(m[0]).replace(/%$/, "")); continue; }
    if (s.role !== "researcher" && s.role !== "app") continue;
    let rest = s.output;
    // "### Read from Title (url)" blocks and "- title: snippet (url)" lines each belong to one site.
    for (const m of s.output.matchAll(/### Read from [^\n]*\((https?:[^)\s]+)\)\n([^#]*)/g)) { add(host(m[1]) || m[1], m[2]); rest = rest.replace(m[0], ""); }
    for (const m of s.output.matchAll(/^- [^\n]*\((https?:[^)\s]+)\)\s*$/gm)) { add(host(m[1]) || m[1], m[0]); rest = rest.replace(m[0], ""); }
    add(s.role === "app" ? `app:${s.app ?? s.id}` : `agent:${s.id}`, rest);
  }
  const res: FactCheck = { total: 0, confirmed: 0, single: 0, computed: 0, missing: [] };
  for (const f of figures(body).slice(0, limit)) {
    const n = norm(f).replace(/%$/, "");
    const sites = [...bySite.entries()].filter(([, set]) => set.has(n)).map(([k]) => k);
    const real = new Set(sites.filter((k) => !k.startsWith("agent:"))).size;
    res.total++;
    if (real >= 2) res.confirmed++;
    else if (real === 1 || sites.length) res.single++;
    else if (computedNums.has(n)) res.computed++;
    else res.missing.push(f);
  }
  return res;
}

/** Slack/Teams incoming-webhook URLs MAX may post a result to; anything else is refused (no open relay). */
export function webhookTarget(raw: string): "slack" | "teams" | null {
  let u: URL; try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  const h = u.hostname.toLowerCase();
  if (h === "hooks.slack.com" && /^\/(services|workflows|triggers)\//.test(u.pathname)) return "slack";
  if (/\.(webhook\.office\.com|logic\.azure\.com|powerplatform\.com)$/.test(h)) return "teams";
  return null;
}

export type MaxActionPick = { app: string; tool: string; why: string };
/** The AI's suggested app actions, kept only when they name a real connected app and one of its changing actions. */
export function parseActionPlan(raw: string, apps: { name: string; tools: string[] }[], limit = 3): MaxActionPick[] {
  const m = raw.match(/\[[\s\S]*\]/); if (!m) return [];
  let items: unknown[] = []; try { const v = JSON.parse(m[0]); items = Array.isArray(v) ? v : []; } catch { return []; }
  const out: MaxActionPick[] = []; const seen = new Set<string>();
  for (const x of items as { app?: unknown; tool?: unknown; why?: unknown }[]) {
    const app = apps.find((a) => a.name.toLowerCase() === String(x?.app ?? "").trim().toLowerCase());
    const tool = app?.tools.find((t) => t === String(x?.tool ?? "").trim());
    if (!app || !tool || seen.has(`${app.name}/${tool}`)) continue;
    seen.add(`${app.name}/${tool}`);
    out.push({ app: app.name, tool, why: String(x?.why ?? "").trim().slice(0, 200) || `Use ${tool} in ${app.name}` });
    if (out.length >= limit) break;
  }
  return out;
}

/** First readable line of a report, for alerts and share messages. */
export function headline(md: string, max = 220): string {
  const line = md.split("\n").map((l) => l.replace(/[#*_`>]/g, "").trim()).find((l) => l.length > 3) ?? "";
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

/** Google apps a goal clearly needs (the user's own mail, calendar or files) — MAX must ask to connect, never fake it with web search. */
export function neededGoogleApps(goal: string): ("google_mail" | "google_calendar" | "google_drive")[] {
  const g = goal.toLowerCase();
  const out: ("google_mail" | "google_calendar" | "google_drive")[] = [];
  if (/\b(gmail|my e-?mails?|my inbox|inbox|unread (mails?|emails?)|my mails?)\b|మెయిల్/.test(g)) out.push("google_mail");
  if (/\b(my calendar|google calendar|calendar|my meetings?|my schedule|my events?)\b|క్యాలెండర్/.test(g)) out.push("google_calendar");
  if (/\b(google drive|my drive|drive files?|my docs?|my sheets?|google docs?|google sheets?)\b|డ్రైవ్/.test(g)) out.push("google_drive");
  return out;
}

/** Untagged goals that chain 3+ apps (data source, spreadsheet, chart, PDF/report, email) run as a desktop workflow. */
export function autoDesktop(goal: string): boolean {
  const g = goal.toLowerCase();
  const groups = [
    /\b(statement|csv|portal|website|gmail|inbox|drive|invoices?|bank|gst)\b|స్టేట్‌మెంట్|బ్యాంక్|వెబ్‌సైట్|డ్రైవ్/,
    /\b(excel|xlsx|spreadsheet|sheet)\b|ఎక్సెల్|షీట్/,
    /\b(chart|graph|pie)\b|చార్ట్|గ్రాఫ్/,
    /\b(pdf|report)\b|పీడీఎఫ్|రిపోర్ట్/,
    /\b(e-?mail|mail|draft)\b|ఈమెయిల్|మెయిల్|డ్రాఫ్ట్/,
  ];
  const hits = groups.map((r) => r.test(g));
  return hits.filter(Boolean).length >= 3 && (hits[1] || hits[3]);
}

/** Advanced MAX modes, chosen by a tag at the start of the goal, e.g. "[Simulate] ..." or "[Project: AURA] ...". */
export type MaxMode = "simulate" | "swarm" | "engineer" | "project" | "verify" | "data" | "employee" | "desktop" | null;
export function modeOf(goal: string): { mode: MaxMode; project?: string; text: string } {
  const m = goal.match(/^\s*\[(simulate|simulation lab|swarm|agent swarm|engineer|project|verify|review|data|employee|desktop|workflow)(?::\s*([^\]]{1,60}))?\]\s*/i);
  if (!m) return { mode: autoDesktop(goal) ? "desktop" : null, text: goal };
  const k = m[1].toLowerCase();
  const mode: MaxMode = k.startsWith("sim") ? "simulate" : k.includes("swarm") ? "swarm" : k === "engineer" ? "engineer" : k === "verify" || k === "review" ? "verify" : k === "data" ? "data" : k === "employee" ? "employee" : k === "desktop" || k === "workflow" ? "desktop" : "project";
  const project = mode === "project" ? (m[2]?.trim() || "General") : undefined;
  return { mode, ...(project ? { project } : {}), text: goal.slice(m[0].length).trim() || goal };
}
export const PROJECT_TAG = (name: string) => `[Project Brain: ${name.slice(0, 60)}]`;

/** Paused tasks hold a far-future lease, so no driver claims them until resumed. */
export const PAUSE_MS = 30 * 86_400_000;
export const isPaused = (t: { status: string; lease_until?: string | null }, now = Date.now()) =>
  isActive(t.status) && !!t.lease_until && new Date(t.lease_until).getTime() - now > 86_400_000;

export type EvalTask = { status: string; goal: string; plan: { status: string; attempts: number }[]; result: string | null; created_at: string; updated_at: string };
export type MaxEval = { total: number; finished: number; completion: number; failRate: number; retryRate: number; avgMinutes: number; byMode: { mode: string; total: number; completion: number }[]; weaknesses: string[]; trend: number | null };
/** Self-evaluation over the user's own finished tasks: completion, failures, retries, speed, per mode, and recent-vs-older trend. */
export function evaluateTasks(tasks: EvalTask[]): MaxEval {
  const ended = tasks.filter((t) => ["done", "failed"].includes(t.status));
  const rate = (xs: EvalTask[]) => (xs.length ? xs.filter((t) => t.status === "done").length / xs.length : 0);
  const steps = ended.flatMap((t) => t.plan);
  const retried = steps.filter((s) => s.attempts > 1 || s.status === "failed").length;
  const mins = ended.filter((t) => t.status === "done").map((t) => (new Date(t.updated_at).getTime() - new Date(t.created_at).getTime()) / 60000).filter((m) => m >= 0 && m < 1440);
  const modes = new Map<string, EvalTask[]>();
  for (const t of ended) { const m = modeOf(t.goal).mode ?? "standard"; modes.set(m, [...(modes.get(m) ?? []), t]); }
  const byMode = [...modes].map(([mode, xs]) => ({ mode, total: xs.length, completion: rate(xs) })).sort((a, b) => b.total - a.total);
  const sorted = [...ended].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const half = Math.floor(sorted.length / 2);
  const trend = sorted.length >= 6 ? rate(sorted.slice(half)) - rate(sorted.slice(0, half)) : null;
  const completion = rate(ended); const retryRate = steps.length ? retried / steps.length : 0;
  const weaknesses: string[] = [];
  if (ended.length && completion < 0.85) weaknesses.push(`Only ${Math.round(completion * 100)}% of tasks finish — try shorter, clearer goals.`);
  if (retryRate > 0.2) weaknesses.push(`${Math.round(retryRate * 100)}% of steps needed a retry — AI services were often busy.`);
  for (const m of byMode) if (m.total >= 2 && m.completion < 0.7) weaknesses.push(`${m.mode} tasks finish only ${Math.round(m.completion * 100)}% of the time.`);
  if (mins.length && mins.reduce((a, b) => a + b, 0) / mins.length > 20) weaknesses.push("Tasks take over 20 minutes on average.");
  return { total: tasks.length, finished: ended.length, completion, failRate: ended.length ? 1 - completion : 0, retryRate, avgMinutes: mins.length ? mins.reduce((a, b) => a + b, 0) / mins.length : 0, byMode, weaknesses, trend };
}

/** Self-check before work starts: a critic re-reads the draft plan against the goal and fixes it. */
export const PLAN_CRITIC = `You are the plan critic for AURA MAX. Before any work starts, think carefully about the DRAFT PLAN against the GOAL: parts of the goal no step covers, steps in the wrong order (something used before it is produced), vague briefs, research without a cross-check, numbers/charts/files without a coder step, duplicate steps, no final writer. Keep every good step; only fix real problems and keep the same step format and roles.
Return ONLY JSON: {"issues":["short issue", ...],"plan":[ ...the full corrected step array, without the final Review step... ]}. If the plan is already good, return {"issues":[],"plan":[]}.`;

/** Applies the critic's reply; keeps the draft when the reply is empty, unreadable or too thin. */
export function applyCritique(raw: string, draft: MaxStep[], goal: string, opts: { computer?: boolean; inputs?: boolean; apps?: string[] } = {}): { plan: MaxStep[]; issues: string[] } {
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) return { plan: draft, issues: [] };
  let o: { issues?: unknown; plan?: unknown };
  try { o = JSON.parse(m[0]); } catch { return { plan: draft, issues: [] }; }
  const issues = (Array.isArray(o.issues) ? o.issues : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 5);
  const steps = Array.isArray(o.plan) ? o.plan : [];
  if (!issues.length || steps.length < 1) return { plan: draft, issues: [] };
  const draftWork = draft.filter((s) => s.role !== "reviewer").length;
  // Count steps parsePlan will really keep; never shrink a big plan to a stub or its generic fallback.
  const usable = steps.filter((x) => WORK_ROLES.includes(String((x as { role?: unknown })?.role ?? "").toLowerCase() as MaxRole) && String((x as { title?: unknown })?.title ?? "").trim().length > 1).length;
  if (usable < Math.min(2, draftWork) || usable < draftWork / 2) return { plan: draft, issues: [] };
  const fixed = parsePlan(JSON.stringify(steps), goal, opts);
  return { plan: fixed, issues };
}

// Words that mean a goal needs fresh facts, files, apps or a big deliverable — not a quick answer.
const NEEDS_WORK = /\b(price|prices|cost|latest|today|current|news|compare|comparison|vs\.?|versus|best|top \d+|research|find|search|market|report|plan|strategy|analy[sz]e|analysis|data|excel|csv|pdf|chart|deck|ppt|spreadsheet|website|http|www\.|github|notion|gmail|drive|calendar|repo|file|files|attached|202\d|weather|stock|review|reviews|list of|itinerary|trip|course|roadmap|budget|forecast)\b/i;

/**
 * Small, self-contained asks ("explain recursion", "write a birthday wish") skip the planner and the
 * plan self-check, so they finish in seconds instead of waiting on a full research plan.
 */
export function quickGoal(goal: string, opts: { inputs?: boolean } = {}): boolean {
  const g = goal.trim();
  if (opts.inputs || /^\[/.test(g) || g.length > 160 || g.split(/\s+/).length > 28) return false;
  // Negative tool constraints are not a positive request for research/files.
  const ask = g.replace(/(?:^|[.!?;]\s*)\s*(?:no|without|do not|don't|dont|skip|avoid)\s+[^.!?;]*/gi, "").trim();
  return !NEEDS_WORK.test(ask);
}

/** Plan for a quick goal: one writer answer, then the usual final review. */
export function quickPlan(goal: string, opts: { computer?: boolean; inputs?: boolean; apps?: string[] } = {}): MaxStep[] {
  return parsePlan(JSON.stringify([{ role: "writer", title: "Answer", brief: `Answer completely and clearly: ${goal}` }]), goal, opts);
}

/** Only plans big enough to have gaps get the extra self-check pass. */
export const needsCritique = (plan: MaxStep[]) => plan.filter((s) => s.role !== "reviewer").length >= 5;
