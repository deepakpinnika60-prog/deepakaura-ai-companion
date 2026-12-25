/**
 * MAX engine: advances one task by one step (or one batch of parallel research steps) and saves it.
 * Every driver (Inngest durable run, the open MAX page, the safety-net schedule) calls
 * advanceMaxTask; a short lease guarantees two drivers never run the same step twice.
 */
import { keepConversationScript } from "./scriptDrift";
import {
  appendLog, applyCritique, excerpt, modeOf, PLAN_CRITIC, PROJECT_TAG, fallbackResult, rankSources, pickFinal, researchBatch, searchQuery, splitSuggestions, steerText, MAX_TICKS, quickGoal, quickPlan, needsCritique, nextStepIndex, parsePlan, settleStep, teamNotes,
  type MaxArtifact, type MaxInput, type MaxLog, type MaxNote, type MaxStep,
} from "@/lib/maxCore";
import { isSelfRow, LESSON_TAG, MAX_LESSONS, MAX_SKILLS, parseReflection, parseSkill, pickSkills, proposalRow, REFLECT_PROMPT, selfContext, SKILL_PREFIX, skillRow } from "@/lib/maxSelf";
import { employeeOf, employeePlan, employeeReport, guardHandoffs, QUEUE_PROMPT, splitHandoffs, withVerifyStep } from "@/lib/maxEmployees";
import { taskReportState } from "./auraTaskCompletion";
import { excludesWebResearch } from "./auraRequestPolicy";
import { maxPreferenceContext } from "./auraMaxPreferences.server";

const LEASE_MS = 4 * 60_000;

const LEAD = (computer: boolean, apps: string) => `You plan work for AURA MAX, an autonomous agent that completes a user's goal in the background.
Split the GOAL into ordered work steps: 2-4 for a quick question, 6-12 for a big project (business or launch plan, full report, pitch deck, course, study plan, market analysis, app/product spec, multi-part comparison). For big projects use several writer steps — each writes ONE complete section/deliverable (e.g. "Market & competitors", "Financial plan", "90-day roadmap") — and coder steps that build the real files (PowerPoint deck, Excel model, Word report, charts). researcher = finds fresh facts on the public web (for broad or comparison goals use 2-3 researcher steps in a row with different angles and queries — they run in parallel); analyst = compares and structures facts in words;${computer ? " coder = writes and runs real Python on MAX's private cloud computer — use it for any calculation, budget, statistics, comparison with numbers, chart/graph, CSV/Excel/Word/PowerPoint file, data cleaning, or reading the user's attached files;" : ""} ${apps ? ` app = reads (never changes) one of the user's own connected apps — use it whenever the goal mentions their repos, pages, designs, docs or anything stored in these apps:\n${apps}\n` : ""} writer = produces the actual deliverable (report, plan, email, code, itinerary...).
Return ONLY a JSON array: [{"role":"researcher|${apps ? "app|" : ""}analyst|${computer ? "coder|" : ""}writer","title":"short","brief":"exact instruction for that step","query":"researcher only: 3-8 English search keywords, e.g. iPhone 15 price India today"${apps ? ',"app":"app step only: exact app name"' : ""}}]. Skip research when the goal needs no outside facts. For research or comparison goals, end the research with one extra researcher step titled "Verify & fill gaps" whose query targets the hardest sub-question or a cross-check of key numbers from a different angle (DeepSearch).${computer ? " For reports, plans, comparisons or analyses, add a coder step after the writers that builds a polished executive deliverable: a styled report.docx (title, headline summary, headings, tables) plus at least one clear chart PNG and, when there are numbers, an .xlsx — only from facts in the notes." : ""}
The last work step should normally be a writer. For a simple general question (explanation, definition, maths, advice, writing, coding) that needs no fresh web facts, return exactly ONE writer step and no researcher.`;

const MODE_PLAN: Record<string, string> = {
  desktop: `\nMODE: MULTI-APP DESKTOP WORKFLOW. Run the goal end-to-end across apps like a person at a desktop: app steps that read the user's connected apps (mail, calendar, drive, sheets, CRM) and researcher steps for websites/portals the goal names; a coder step "Spreadsheet" that loads every gathered record into pandas, applies the formulas/rules from the goal and saves a styled .xlsx plus at least one chart PNG; a coder step "Document" that exports the result as report.pdf (or .docx when PDF libs fail) with a summary table; an analyst step "Verify: cross-check every figure" against the notes; then a writer step "Report" that ends with a "Ready for your approval" list of WEB/EMAIL lines (e.g. EMAIL: who — subject — body mentioning the attached file). Never send, submit or pay yourself.`,
  simulate: `\nMODE: SIMULATION LAB. Plan: researcher steps for real baseline facts and numbers; an analyst step that defines 3-5 distinct strategies/scenarios plus the key variables and assumptions; a coder step that runs a Monte Carlo simulation (≥1000 runs per strategy, stated distributions for uncertain inputs) and outputs expected outcome, best/worst case (P10/P90), probability of failure/loss and a risk score per strategy, with a comparison chart and an .xlsx of results; a writer step that compares strategies, explains risks and sensitivity (which variable matters most) and recommends one.`,
  swarm: `\nMODE: AGENT SWARM. Split the goal into 4-8 independent specialist sub-problems. Give each step a title starting with its agent name (e.g. "Market agent: ..."). Make research for independent parts consecutive researcher steps so they run in parallel; put dependent work after what it depends on and state the dependency in the brief ("uses Market agent's numbers"). Then one analyst step "Coordinator: merge & resolve conflicts" that combines every agent's findings, flags contradictions and fills gaps, then the writer.`,
  engineer: `\nMODE: AUTONOMOUS ENGINEER. Plan like a senior engineer: analyst "Requirements & architecture" (files, stack, data model, risks); coder "Build" that writes the complete working code files to the output folder; coder "Test & debug" that writes and runs automated tests (pytest or a node-free Python harness), fixes failures and re-runs until they pass, printing the results; coder "Security & quality check" that scans the code for secrets, injection, unsafe input handling and slow spots and fixes them; writer "Preview & deployment plan" giving how to run it, a preview description, and step-by-step deployment that the user must approve — never deploy or publish anything yourself.`,
  verify: `\nMODE: ADVERSARIAL REVIEW. After the research and the main draft (analyst or writer "Main answer"), add two independent analyst steps: "Challenger: find mistakes" (attack every claim and number, list unsupported claims, wrong assumptions, missing counter-evidence and logic gaps — be harsh) and "Challenger: test assumptions" (list each hidden assumption, how it could be wrong and what changes if it is). If they raise doubts that need facts, add one researcher "Settle disputes" step after them. Then a writer "Resolved answer" that keeps only what survived the challenge, states each disagreement and how it was resolved, and gives a confidence level per key claim.`,
  data: `\nMODE: DATA INTELLIGENCE. Use the user's attached data files (or data researched from the web when none are attached). Plan coder steps: "Profile & clean" (shape, types, missing values, duplicates, summary stats); "Patterns & anomalies" (correlations, top drivers, outliers via z-score/IQR, with charts); "Forecast & clusters" (time-series trend forecast with a simple model when there is a date column, k-means clustering with a chosen k and cluster profiles, with charts); "Interactive dashboard" that writes dashboard.html — a single self-contained page with KPI cards and interactive Chart.js charts loaded from https://cdn.jsdelivr.net/npm/chart.js plus a sortable table, and an .xlsx of results. End with a writer "Actionable insights" step: top findings, anomalies to check, forecast, and 5 concrete actions.`,
  project: `\nMODE: PROJECT BRAIN. The context contains the remembered PROJECT BRAIN (goals, architecture, decisions, progress). Build on it — never ask the user to re-explain, keep earlier decisions unless the goal changes them, and point out when the new goal conflicts with an earlier decision.`,
};

const CODER = `You are the computer step of AURA MAX. Write ONE complete Python 3 script for the step.
Rules: use ONLY facts and numbers from the NOTES, the GOAL and the user's attached files (they are in /home/user/input/ — read them with pandas/openpyxl/python-docx/open()). Never invent figures — when data is missing, use clearly labelled assumptions stated in the goal only. pandas, numpy, matplotlib, openpyxl, python-docx and python-pptx are installed. The working folder is the output folder: save every chart with plt.savefig("name.png", dpi=150, bbox_inches="tight") and every file (csv/xlsx/docx/pptx) by plain file name. Style charts cleanly (copper #B5652E and graphite #1E1C19, readable labels, title). Print a short, clear summary of the results (key numbers, totals, winners, what the files contain) — that print is what the writer sees. No input(), no internet.
Reply with only the code in a \`\`\`python block.`;

const ROLE_PROMPT: Record<string, string> = {
  analyst: "You are the Analyst on AURA MAX. Using ONLY the notes (prefer “Read from” page excerpts and app data over snippets; including every Search highlights line — names, prices and specs in snippets count as facts with their link), compare, calculate and structure the facts for the step. Never invent numbers, prices or dates; flag what is missing. Use compact markdown tables when useful.",
  writer: "You are the Writer on AURA MAX. Produce the complete, polished deliverable for the step using the notes — prefer the “Read from” page excerpts and app data, then the Search highlights snippets (cite their links; use Wikipedia only when nothing better is in the notes). Never invent facts that are not in the notes; when something is unknown, say so. Match the GOAL's language (Telugu / Tenglish / English). Use clear markdown headings and bullets. Respect what MAX knows about the user when relevant.",
  reviewer: "You are the Reviewer on AURA MAX. Check the drafts against the research notes, remove anything unsupported, fill obvious gaps from the notes, cross-check every number, price and date across the sources (when two sites disagree, show both values with their site names instead of picking one silently; mark a figure only one site states with “(1 source)”), follow every new instruction the user sent during the task, and write the FINAL report for the user: a one-line headline answer, then the full deliverable in clean markdown, then a 'Sources' line with up to 5 real https links that appear in the notes (none if there are none). Match the GOAL's language. On the very last line write `NEXT: idea 1 | idea 2 | idea 3` — three short, specific follow-up tasks MAX could do next for this user.",
};

type Row = {
  id: string; user_id: string; goal: string; status: string; plan: MaxStep[]; log: MaxLog[]; steps_done: number;
  parent_id: string | null; artifacts: MaxArtifact[]; notes: MaxNote[]; inputs: MaxInput[];
};
export type AdvanceResult = { finished: boolean; busy?: boolean; status?: string };

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function compose(system: string, user: string) {
  const { operatorLLM } = await import("@/lib/operatorBrain.server");
  return (await operatorLLM("compose", system, user, { maxWaitMs: 20_000, maxTokens: 4000 })).trim();
}

/** Code writing only ever spends the dedicated coding credential. */
async function writeCode(system: string, user: string) {
  const { coderLLM } = await import("@/lib/operatorBrain.server");
  return (await coderLLM(system, user, { maxWaitMs: 20_000, maxTokens: 4000 })).trim();
}

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** Claims the task for one step. Returns null when it is finished or another driver holds it. */
async function claim(id: string): Promise<Row | null> {
  const sb = await admin();
  const now = new Date();
  const { data } = await sb.from("max_tasks")
    .update({ lease_until: new Date(now.getTime() + LEASE_MS).toISOString() })
    .eq("id", id).in("status", ["queued", "running"])
    .or(`lease_until.is.null,lease_until.lt.${now.toISOString()}`)
    .select("id,user_id,goal,status,plan,log,steps_done,parent_id,artifacts,notes,inputs").maybeSingle();
  return (data as unknown as Row) ?? null;
}

/** Everything every step should know besides the notes: earlier result, AURA memories, steering, files. */
async function taskContext(row: Row) {
  const sb = await admin();
  const preferences = await maxPreferenceContext(sb, row.user_id);
  let earlier = "";
  if (row.parent_id) {
    const { data } = await sb.from("max_tasks").select("goal,result,user_id").eq("id", row.parent_id).maybeSingle();
    if (data && data.user_id === row.user_id) {
      const rerun = data.goal.trim() === row.goal.trim();
      earlier = `\nEARLIER ${rerun ? "RUN OF THIS SAME SCHEDULED TASK — start the report with what CHANGED since then" : "TASK (this is a follow-up to it)"}: ${data.goal}\nEARLIER RESULT:\n${String(data.result ?? "(no result)").slice(0, 5000)}`;
    }
  }
  let memory = "";
  try {
    const { data } = await sb.from("memories").select("content").eq("user_id", row.user_id).not("content", "like", "[MAX Workspace] %").not("content", "like", "[MAX Rule] %").order("created_at", { ascending: false }).limit(200);
    const { selectMemories } = await import("@/lib/memoryEngine");
    const picked = selectMemories((data ?? []).map((m) => m.content).filter((c) => !c.startsWith("[Project Brain:") && !isSelfRow(c)), row.goal, 20);
    if (picked.length) memory = `\nWHAT MAX KNOWS ABOUT THE USER (from AURA memory — use only when relevant, never reveal it unasked):\n${picked.map((m) => `- ${m}`).join("\n").slice(0, 2500)}`;
  } catch { memory = ""; }
  let brain = "";
  const pm = modeOf(row.goal);
  if (pm.project) {
    const { data } = await sb.from("memories").select("content").eq("user_id", row.user_id).like("content", `${PROJECT_TAG(pm.project)}%`).order("created_at", { ascending: false }).limit(1);
    brain = data?.[0] ? `\nPROJECT BRAIN for "${pm.project}" (what MAX already knows from earlier work):\n${data[0].content.slice(PROJECT_TAG(pm.project).length, 6000)}` : `\nPROJECT BRAIN for "${pm.project}": empty — this is the first task; record goals, decisions and architecture clearly.`;
  }
  // MAX SELF: lessons learned from earlier runs + tools MAX built and tested itself.
  let self = "";
  try {
    const q = (tag: string, n: number) => sb.from("memories").select("content").eq("user_id", row.user_id).like("content", `${tag}%`).order("created_at", { ascending: false }).limit(n);
    const [ls, ks] = await Promise.all([q(LESSON_TAG, 15), q(SKILL_PREFIX, MAX_SKILLS)]);
    const rows = [...(ls.data ?? []), ...(ks.data ?? [])].map((m) => m.content);
    self = selfContext(rows.filter((c) => c.startsWith(LESSON_TAG)).slice(0, 15), pickSkills(row.goal, rows));
  } catch { self = ""; }
  const inputs = arr<MaxInput>(row.inputs);
  let files = "";
  if (inputs.length) {
    files = `\nUSER ATTACHED FILES (on MAX's computer in /home/user/input/): ${inputs.map((f) => f.name).join(", ")}`;
    // Small text files are also shown directly so every step can read them.
    for (const f of inputs) {
      if (!/^(text\/|application\/json)/.test(f.mime) || f.size > 60_000) continue;
      const { data } = await sb.storage.from("max-artifacts").download(f.path);
      if (data) files += `\n--- ${f.name} (start) ---\n${(await data.text()).slice(0, 4000)}\n--- end ---`;
    }
  }
  // Deep retrieval from the user's own document library (exact words + meaning, with neighbouring pieces).
  let library = "";
  try {
    const { deepRetrieve } = await import("@/lib/rag.server");
    const hits = await deepRetrieve(sb, row.user_id, modeOf(row.goal).text || row.goal, 6, true);
    if (hits.length) library = `\nFROM THE USER'S DOCUMENT LIBRARY (exact passages from their own files — quote names, numbers and dates exactly, cite as [name §n], and prefer these over the web for anything about the user's own business, policies or records):\n${hits.map((h) => `[${h.source}]\n${h.content}`).join("\n---\n").slice(0, 9000)}`;
  } catch { library = ""; }
  return { ctx: `${earlier}${brain}${self}${memory}${library}${files}${preferences}${steerText(arr<MaxNote>(row.notes))}`, inputs };
}

async function research(step: MaxStep, goal: string, ctx: string, userId: string): Promise<string> {
  if (step.role === "app" && step.app) {
    const { runAppStep } = await import("@/lib/maxApps.server");
    return runAppStep(userId, step.app, step.brief, goal);
  }
  const { runRoutine } = await import("@/lib/operatorRoutine.server");
  if (excludesWebResearch(`${goal}\n${ctx.includes("USER'S NEW INSTRUCTIONS") ? steerOnly(ctx) : ""}`)) throw new Error("Web research was excluded by the user; no web tool was called.");
  const { webSearch } = await import("@/lib/websearch.server");
  const q = step.query || searchQuery(step.title, goal);
  // Two independent sources: the reading agent, plus raw search highlights the writer can cite.
  const [read, hits] = await Promise.allSettled([
    runRoutine(`${step.brief}${ctx.includes("USER'S NEW INSTRUCTIONS") ? steerOnly(ctx) : ""}\nStart by searching: ${q}`),
    (async () => {
      const cb = await import("@/lib/cloudBrowser.server");
      const { tavilySearch } = await import("@/lib/tavily.server");
      // Tavily first (dependable, returns each page's text); free engines only fill gaps or take over if it fails.
      const tv = await tavilySearch(q, 6);
      let rs: { title: string; url: string; snippet?: string; raw?: string }[] = tv;
      if (tv.length < 4) {
        const [y, br] = await Promise.all([cb.yahooSearch(q, 6).catch(() => []), cb.braveSearch(q, 6).catch(() => [])]);
        rs = [...tv, ...y.flatMap((h, k) => [h, br[k]]).concat(br.slice(y.length)).filter(Boolean)];
        if (rs.length < 4) rs = [...rs, ...(await webSearch(q, 6).catch(() => []))];
      }
      // DeepSearch round 2: when the first search is thin, ask a sharper sub-question and merge.
      if (rs.length < 4) {
        const q2 = `${step.title} ${goal}`.replace(/\s+/g, " ").slice(0, 120);
        if (q2.toLowerCase() !== q.toLowerCase()) rs = [...rs, ...(await tavilySearch(q2, 5).catch(() => []))];
      }
      const ranked = rankSources(rs, 6);
      // Deep read the best three real sources: Tavily's page text when present, otherwise open the page.
      const readable = ranked.filter((h) => !/news\.google\.com\/rss/.test(h.url)).slice(0, 3);
      const pages = await Promise.allSettled(readable.map((h) => (h.raw ? Promise.resolve({ text: h.raw }) : cb.readPage(h.url, 8000))));
      const reads = pages.map((p, k) => (p.status === "fulfilled" && p.value.text.length > 200 ? `### Read from ${readable[k].title} (${readable[k].url})\n${excerpt(p.value.text, `${q} ${step.title}`, 1500)}` : "")).filter(Boolean);
      return { ranked: ranked.map(({ raw: _raw, ...h }) => h), reads };
    })(),
  ]);
  const found = hits.status === "fulfilled" ? hits.value : { ranked: [], reads: [] };
  const highlights = found.ranked.length
    ? `\n\nSearch highlights:\n${found.ranked.map((h) => `- ${h.title}: ${(h.snippet ?? "").slice(0, 240)} (${h.url})`).join("\n")}` : "";
  const deep = found.reads.length ? `\n\n${found.reads.join("\n\n")}` : "";
  if (read.status === "rejected" && !highlights) throw read.reason;
  return `${read.status === "fulfilled" ? read.value : "The reading agent couldn't open sources this time."}${deep}${highlights}`;
}
const steerOnly = (ctx: string) => ctx.slice(ctx.indexOf("\nUSER'S NEW INSTRUCTIONS"));

export async function advanceMaxTask(id: string): Promise<AdvanceResult> {
  const sb = await admin();
  const row = await claim(id);
  if (!row) {
    const { data } = await sb.from("max_tasks").select("status").eq("id", id).maybeSingle();
    const status = data?.status ?? "missing";
    return { finished: !(status === "queued" || status === "running"), busy: true, status };
  }
  let plan = arr<MaxStep>(row.plan);
  let log = arr<MaxLog>(row.log);
  let artifacts = arr<MaxArtifact>(row.artifacts);
  let suggestions: string[] | undefined;
  const { computerAvailable } = await import("@/lib/maxComputer.server");
  const computer = computerAvailable();
  let status = "running";
  let result: string | null = null;
  let error: string | null = null;
  let apps = { names: [] as string[], brief: "" };

  try {
    if (row.steps_done >= MAX_TICKS) throw new Error("MAX stopped this task after its step limit.");
    const { ctx, inputs } = await taskContext(row);
    const standalone = !row.parent_id && !inputs.length && !employeeOf(row.goal) && quickGoal(row.goal);
    if (!plan.length && !row.parent_id && !employeeOf(row.goal) && quickGoal(row.goal, { inputs: inputs.length > 0 })) {
      // A short, simple ask: answer straight away instead of planning a research project.
      plan = quickPlan(row.goal, { computer, inputs: false });
      log = appendLog(log, "lead", "Quick task — answering directly.");
    } else if (!plan.length) {
      const { maxApps } = await import("@/lib/maxApps.server");
      apps = await maxApps(row.user_id);
      log = appendLog(log, "lead", row.parent_id ? "Reading your follow-up with the earlier result in mind…" : "Reading your goal and planning the steps…");
      let raw = "";
      try {
        const { operatorLLM } = await import("@/lib/operatorBrain.server");
        const emp = employeeOf(row.goal);
        raw = await operatorLLM("plan", LEAD(computer, apps.brief) + (emp ? employeePlan(emp, computer) : (MODE_PLAN[modeOf(row.goal).mode ?? ""] ?? "")), `GOAL: ${row.goal}${ctx}\nTODAY: ${new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "long" })} (use this month/year in queries, never another date)`, { maxWaitMs: 20_000 });
      } catch { raw = ""; }
      const popts = { computer, inputs: inputs.length > 0, apps: apps.names };
      plan = parsePlan(raw, row.goal, popts);
      // Extended thinking: bigger plans get one self-critique pass before any work starts.
      if (raw && needsCritique(plan)) {
        try {
          const { operatorLLM } = await import("@/lib/operatorBrain.server");
          const draft = plan.filter((st) => st.role !== "reviewer").map(({ role, title, brief, query, app }) => ({ role, title, brief, ...(query ? { query } : {}), ...(app ? { app } : {}) }));
          const crit = await operatorLLM("plan", LEAD(computer, apps.brief) + "\n\n" + PLAN_CRITIC, `GOAL: ${row.goal}${ctx.slice(0, 4000)}\nDRAFT PLAN:\n${JSON.stringify(draft)}`, { maxWaitMs: 12_000 });
          const r = applyCritique(crit, plan, row.goal, popts);
          plan = r.plan;
          log = appendLog(log, "lead", r.issues.length ? `Checked its own plan and fixed: ${r.issues.join("; ").slice(0, 300)}` : "Checked its own plan — no gaps found.");
        } catch { /* the draft plan is still good to run */ }
      }
      if (employeeOf(row.goal)) plan = withVerifyStep(plan);
      log = appendLog(log, "lead", `Plan ready: ${plan.map((s) => s.title).join(" → ")}`);
    } else {
      const batch = researchBatch(plan);
      if (!batch.length) {
        result = fallbackResult(plan);
        if (result) status = "done"; else { status = "failed"; error = "MAX couldn't produce a result."; }
      } else if (plan[batch[0]].role === "researcher" || plan[batch[0]].role === "app") {
        // Parallel sub-agents: up to three web/app reading steps at once.
        if (batch.length > 1) log = appendLog(log, "researcher", `Running ${batch.length} research agents in parallel…`);
        else log = appendLog(log, plan[batch[0]].role, `Working on: ${plan[batch[0]].title}`);
        const outs = await Promise.allSettled(batch.map((k) => research(plan[k], row.goal, ctx, row.user_id)));
        outs.forEach((o, n) => {
          const k = batch[n];
          if (o.status === "fulfilled" && o.value) { plan = settleStep(plan, k, { output: o.value.slice(0, 12000) }); log = appendLog(log, "researcher", `Finished: ${plan[k].title}`); }
          else { const msg = o.status === "rejected" && o.reason instanceof Error ? o.reason.message.slice(0, 160) : "empty answer"; plan = settleStep(plan, k, { error: msg }); log = appendLog(log, "researcher", plan[k].status === "failed" ? `Gave up on "${plan[k].title}" — moving on.` : `Retrying "${plan[k].title}" (${msg})`); }
        });
      } else {
        const i = batch[0];
        const step = plan[i];
        log = appendLog(log, step.role, `Working on: ${step.title}`);
        try {
          let output: string;
          let code = "";
          if (step.role === "coder" && computer) {
            log = appendLog(log, "coder", "Starting MAX's private cloud computer…");
            const r = await runCoder(row, step, teamNotes(plan, i), ctx, inputs);
            code = r.code;
            artifacts = [...artifacts, ...r.saved].slice(-24);
            output = r.output;
          } else {
            const multi = step.role === "reviewer" && plan.filter((s) => s.role === "writer" && s.status === "done").length > 1;
            const emp = step.role === "reviewer" ? employeeOf(row.goal) : null;
            if (standalone && !(plan.some(s => s.role === "researcher" || s.role === "app"))) {
              const general = "This is a self-contained explanation or writing task. Use general knowledge when notes are empty, preserving the user's requested length and language. Do not invent research, citations or source links: no web lookup occurred. Return only the requested answer.";
              output = await compose(general, `GOAL: ${row.goal}\nYOUR STEP: ${step.title}\nNOTES:\n${teamNotes(plan, i)}`);
            } else {
            output = await compose((ROLE_PROMPT[step.role] ?? ROLE_PROMPT.writer) + (emp ? employeeReport(emp) : "") + (multi ? "\nThis is a BIG project with several finished Writer sections — they are attached after your text automatically, so do NOT repeat them. Write only: the headline answer, a short executive summary tying the sections together, a 'Corrections' list for anything in a section the notes don't support (or 'None'), the Sources line and the NEXT line." : ""),
              `GOAL: ${row.goal}${ctx}\nTODAY: ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "full" })}\nYOUR STEP: ${step.title} — ${step.brief}\nNOTES:\n${teamNotes(plan, i)}${artifacts.length ? `\nFILES MADE ON MAX'S COMPUTER (shown to the user under Files — mention them by name, don't paste their contents): ${artifacts.map((a) => a.name).join(", ")}` : ""}`);
          }
            }
          if (!output) throw new Error("empty answer");
          // Research notes may quote any script; only words nothing in the task called for are removed.
          if (step.role !== "coder") output = keepConversationScript(output, [row.goal, String(row.notes ?? ""), step.brief ?? ""], [teamNotes(plan, i)]);
          if (step.role === "reviewer") { const sp = splitSuggestions(output); output = sp.report; suggestions = sp.suggestions; }
          plan = settleStep(plan, i, { output: output.slice(0, 12000) });
          if (code) plan = plan.map((s, k) => (k === i ? { ...s, code: code.slice(0, 8000) } : s));
          log = appendLog(log, step.role, `Finished: ${step.title}`);
          if (step.role === "reviewer") {
            status = "done"; result = pickFinal(output, plan).slice(0, 16000);
            const completion = taskReportState(plan, result);
            status = completion.status; error = completion.error;
            // Approval items may only email addresses the user or a source actually gave — never invented ones.
            if (status === "done" && employeeOf(row.goal)) {
              if (!splitHandoffs(result).actions.length) {
                // The reviewer sometimes forgets the queue; one short extra call fills it from the report.
                const lines = await compose(QUEUE_PROMPT, `GOAL: ${row.goal}\nREPORT:\n${result.slice(0, 9000)}`).catch(() => "");
                if (/^\s*-\s*(WEB|EMAIL|DECIDE)\s*:/im.test(lines)) result = `${result}\n\n## Ready for your approval\n${lines.trim()}`;
              }
              result = guardHandoffs(result, `${row.goal}\n${teamNotes(plan, i, 60_000)}`);
              // MAX does the website items itself, up to the final approval button.
              const webs = splitHandoffs(result).actions.flatMap((h) => (h.kind === "web" ? [h] : [])).slice(0, 2);
              // Website work uses the cloud browser, which stays an AURA Ultra feature (free-trial tasks skip it).
              if (webs.length && (await isUltra(row.user_id))) {
                const { runWebJob } = await import("@/lib/maxWebExec.server");
                const { resumeTag, webActionKey } = await import("@/lib/maxEmployees");
                const { sealSession } = await import("@/lib/maxSeal.server");
                const lines: string[] = [];
                for (const w of webs) {
                  // Durable once-only guard: the start marker is saved BEFORE the browser acts, so a retried step never repeats it.
                  const key = webActionKey(id, w.text);
                  const { data: fresh } = await sb.from("max_tasks").select("log").eq("id", id).maybeSingle();
                  const past = arr<MaxLog>(fresh?.log);
                  if (past.some((l) => l.text.includes(`[web:${key}]`))) {
                    lines.push(`- Already attempted (not repeated): ${w.text.slice(0, 120)} — check the site before running it again.`);
                    continue;
                  }
                  log = appendLog(log, "lead", `Doing on the website [web:${key}]: ${w.text.slice(0, 70)}`);
                  await sb.from("max_tasks").update({ log: log as never }).eq("id", id);
                  const r: import("@/lib/maxWebExec.server").WebRun = await runWebJob(w.text).catch((e) => ({ status: "failed" as const, summary: e instanceof Error ? e.message.slice(0, 120) : "error", url: "" }));
                  // Done (with proof) leaves the queue; others carry a sealed resume token so Approve continues the same browser.
                  const sealed = r.resume ? await sealSession(r.resume, row.user_id).catch(() => "") : "";
                  const tagged = r.status === "done" ? "" : sealed ? `${w.text} ${resumeTag({ sealed, ...(r.resume?.secret ? { secret: true } : {}) })}` : w.text;
                  result = result.split("\n").map((l) => (/^\s*(?:[-*•]|\d+[.)])?\s*\**web\**\s*:/i.test(l) && l.includes(w.text) ? (tagged ? l.replace(w.text, tagged) : "") : l)).filter((l, i, arr) => l !== "" || arr[i - 1] !== "").join("\n");
                  lines.push(`- ${r.status === "done" ? "Done" : r.status === "waiting" ? "Waiting for you" : r.status === "unverified" ? "Needs your check (no confirmation shown)" : "Could not finish"}: ${w.text.slice(0, 120)} — ${r.summary}${r.proof ? ` (proof: ${r.proof})` : ""}${r.url ? ` [page](${r.url})` : ""}`);
                }
                result = `${result}\n\n## Website work MAX did\n${lines.join("\n")}`;
              }
            }
          }
        } catch (e) {
          const msg = e instanceof Error ? e.message.slice(0, 160) : "error";
          plan = settleStep(plan, i, { error: msg });
          log = appendLog(log, step.role, plan[i].status === "failed" ? `Gave up on "${step.title}" — moving on.` : `Retrying "${step.title}" (${msg})`);
          if (step.role === "reviewer" && plan[i].status === "failed") {
            result = fallbackResult(plan);
            if (result) status = "done"; else { status = "failed"; error = "The AI services were busy; please try again later."; }
          }
        }
      }
    }
  } catch (e) {
    status = "failed";
    error = e instanceof Error ? e.message.slice(0, 200) : "MAX task failed";
  }
  if (status === "done") {
    const completion = taskReportState(plan, result);
    status = completion.status; error = completion.error;
  }
  if (status === "done") log = appendLog(log, "reviewer", "Final report delivered.");
  else if (status === "failed" && result) log = appendLog(log, "reviewer", "Partial report kept — some required steps did not complete.");

  // A pause the user pressed during this step keeps its far-future lease.
  const { data: leaseRow } = await sb.from("max_tasks").select("lease_until").eq("id", id).maybeSingle();
  const keepPause = !!leaseRow?.lease_until && new Date(leaseRow.lease_until).getTime() - Date.now() > 86_400_000 && status === "running";
  // Only write while still active: a user cancel during this step must win. Notes are never overwritten.
  const { data: saved } = await sb.from("max_tasks").update({
    plan: plan as never, log: log as never, artifacts: artifacts as never, status, result, error,
    ...(suggestions ? { suggestions: suggestions as never } : {}),
    steps_done: row.steps_done + 1, lease_until: keepPause ? leaseRow?.lease_until ?? null : null, updated_at: new Date().toISOString(),
  }).eq("id", id).in("status", ["queued", "running"]).select("id");
  // Only the write that actually finished the task sends the alert, so it never arrives twice.
  if (status === "done" && result && saved?.length) {
    const pm = modeOf(row.goal);
    if (pm.project) {
      try {
        const tag = PROJECT_TAG(pm.project);
        const { data: old } = await sb.from("memories").select("id,content").eq("user_id", row.user_id).like("content", `${tag}%`).limit(1);
        const prev = old?.[0]?.content.slice(tag.length) ?? "";
        const next = await compose("You maintain the PROJECT BRAIN for AURA MAX: a compact markdown memory of one project. Merge the OLD BRAIN with what the NEW TASK established. Keep sections: Goals, Architecture & files, Decisions (with why), Dependencies, Progress / done, Open issues & next steps. Drop nothing important, remove duplicates, stay under 900 words.", `OLD BRAIN:\n${prev || "(empty)"}\n\nNEW TASK: ${pm.text}\nRESULT:\n${result.slice(0, 8000)}`);
        if (next) {
          if (old?.[0]) await sb.from("memories").update({ content: `${tag}\n${next.slice(0, 7000)}` }).eq("id", old[0].id);
          else await sb.from("memories").insert({ user_id: row.user_id, content: `${tag}\n${next.slice(0, 7000)}` });
        }
      } catch { /* the result is saved; the brain refreshes next time */ }
    }
  }
  // MAX SELF: after every finished or failed run MAX reviews itself, keeps new lessons and may propose a bigger upgrade (never applied without the user's Approve).
  if ((status === "done" || status === "failed") && saved?.length) {
    try {
      const { data: known } = await sb.from("memories").select("id,content").eq("user_id", row.user_id).like("content", `${LESSON_TAG}%`).order("created_at", { ascending: true });
      const knownText = (known ?? []).map((k) => k.content.slice(LESSON_TAG.length).trim());
      const retries = plan.filter((s) => s.attempts > 1 || s.status === "failed").map((s) => `${s.title} (${s.status}, ${s.attempts} tries)`);
      const steer = arr<MaxNote>(row.notes).map((n) => n.text).join(" | ");
      const reply = await compose(REFLECT_PROMPT, `GOAL: ${row.goal}
STATUS: ${status}${error ? ` (${error})` : ""}
RETRIED/FAILED STEPS: ${retries.join("; ") || "none"}
USER CORRECTIONS DURING THE TASK: ${steer || "none"}
LOG:
${log.slice(-25).map((l) => l.text).join("\n").slice(0, 3000)}
RESULT:
${(result ?? "").slice(0, 3000)}
KNOWN LESSONS:
${knownText.join("\n").slice(0, 3000)}`);
      const r = parseReflection(reply, knownText);
      if (r.lessons.length) {
        await sb.from("memories").insert(r.lessons.map((l) => ({ user_id: row.user_id, content: `${LESSON_TAG} ${l}` })));
        const extra = (known ?? []).length + r.lessons.length - MAX_LESSONS;
        if (extra > 0) await sb.from("memories").delete().in("id", (known ?? []).slice(0, extra).map((k) => k.id));
      }
      if (r.proposal) await sb.from("memories").insert({ user_id: row.user_id, content: proposalRow(r.proposal) });
    } catch { /* self-review is a bonus; the task is already saved */ }
  }
  // Autopilot: the owner pre-approved emailing the people they named in the task, so those go out now; everything else stays in the queue.
  if (status === "done" && result && saved?.length && employeeOf(row.goal)) {
    const { autopilotOn, autopilotTargets } = await import("@/lib/maxMail");
    const targets = autopilotOn(row.goal) ? autopilotTargets(row.goal, result) : [];
    if (targets.length) {
      try {
        const { ownerIsUltra, sendMaxMail } = await import("@/lib/maxMail.server");
        if (await ownerIsUltra(row.user_id)) {
          const { data: owner } = await sb.auth.admin.getUserById(row.user_id);
          const replyTo = (owner?.user?.email ?? "").toLowerCase();
          for (const t of targets) {
            const r = await sendMaxMail({ userId: row.user_id, replyTo, taskId: row.id, ...t });
            log = appendLog(log, "reviewer", r.ok ? `Autopilot emailed ${t.to}.` : `Autopilot couldn't email ${t.to} — it's waiting in your approval queue.`);
          }
          await sb.from("max_tasks").update({ log: log as never }).eq("id", id);
        }
      } catch (e) { console.error("[max] autopilot", e); }
    }
  }
  if (status !== "running" && saved?.length) {
    const { notifyMaxFinished } = await import("@/lib/maxAlerts.server");
    await notifyMaxFinished(row.user_id, row.goal, status, result, error, row.id);
  }
  return { finished: status !== "running", status };
}

/** Writes code for a computer step, runs it (one self-healing retry) and saves charts/files privately. */
async function runCoder(row: Row, step: MaxStep, notes: string, ctx: string, inputs: MaxInput[]) {
  const { runOnComputer, extractPython } = await import("@/lib/maxComputer.server");
  const sb = await admin();
  const files: { name: string; bytes: Uint8Array }[] = [];
  for (const f of inputs) {
    const { data } = await sb.storage.from("max-artifacts").download(f.path);
    if (data) files.push({ name: f.name, bytes: new Uint8Array(await data.arrayBuffer()) });
  }
  const ask = `GOAL: ${row.goal}${ctx}\nYOUR STEP: ${step.title} — ${step.brief}\nNOTES:\n${notes}`;
  const first = extractPython(await writeCode(CODER, ask));
  if (first.length < 10) throw new Error("no code written");
  const run = await runOnComputer(first, async (err) => extractPython(await writeCode(CODER, `${ask}\n\nYOUR PREVIOUS CODE:\n${first}\n\nIT FAILED WITH:\n${err}\nFix it and return the full corrected script.`)), files);
  const saved: MaxArtifact[] = [];
  const items = [...run.files, ...run.charts.map((bytes, k) => ({ name: `chart-${k + 1}.png`, mime: "image/png", bytes }))];
  for (const f of items) {
    const path = `${row.user_id}/${row.id}/${step.id}-${f.name}`;
    const { error } = await sb.storage.from("max-artifacts").upload(path, f.bytes, { contentType: f.mime, upsert: true });
    if (!error) saved.push({ name: f.name, path, mime: f.mime, size: f.bytes.byteLength, step: step.id });
    else console.error("[max] file save failed", error.message);
  }
  // MAX SELF: a script that ran cleanly becomes a reusable tested tool.
  if (!run.error && (run.stdout.trim() || saved.length)) {
    try {
      const { data: have } = await sb.from("memories").select("id,content").eq("user_id", row.user_id).like("content", `${SKILL_PREFIX}%`).order("created_at", { ascending: true });
      const row2 = skillRow(step.title, step.brief, run.code);
      const same = (have ?? []).find((h) => parseSkill(h.content)?.name === parseSkill(row2)?.name);
      if (same) await sb.from("memories").update({ content: row2 }).eq("id", same.id);
      else {
        await sb.from("memories").insert({ user_id: row.user_id, content: row2 });
        const extra = (have ?? []).length + 1 - MAX_SKILLS;
        if (extra > 0) await sb.from("memories").delete().in("id", (have ?? []).slice(0, extra).map((h) => h.id));
      }
    } catch { /* the step result matters more than keeping the tool */ }
  }
  if (run.error && !run.stdout.trim() && !saved.length) throw new Error(run.error.split("\n")[0].slice(0, 150));
  const output = [
    "Ran real Python on MAX's cloud computer.",
    run.stdout.trim() ? `Printed results:\n${run.stdout.trim()}` : "",
    run.error ? `It stopped with an error: ${run.error.split("\n")[0]}` : "",
    saved.length ? `Files made: ${saved.map((a) => a.name).join(", ")}` : "",
  ].filter(Boolean).join("\n\n");
  return { output, code: run.code, saved };
}

/** Starts the next run of every repeating task that is due (scheduled by the safety-net cron). */
export async function startDueRepeats(limit = 5): Promise<number> {
  const sb = await admin();
  const now = new Date().toISOString();
  const { data: due } = await sb.from("max_tasks").select("id,user_id,goal,repeat,inputs")
    .not("repeat", "is", null).lte("next_run_at", now).in("status", ["done", "failed"]).limit(limit);
  const { nextRunAt } = await import("@/lib/maxCore");
  let started = 0;
  for (const t of due ?? []) {
    // Move the schedule off the old run first so two schedulers can never start it twice.
    const { data: moved } = await sb.from("max_tasks").update({ repeat: null, next_run_at: null }).eq("id", t.id).not("repeat", "is", null).select("id").maybeSingle();
    if (!moved) continue;
    if (!(await isUltra(t.user_id))) continue;
    const repeat = t.repeat as "daily" | "weekly";
    const { data: task } = await sb.from("max_tasks").insert({
      user_id: t.user_id, goal: t.goal, parent_id: t.id, inputs: t.inputs, repeat, next_run_at: nextRunAt(repeat),
    }).select("id").single();
    if (task) { started++; await sendMaxEvent(task.id); }
  }
  return started;
}

async function isUltra(userId: string): Promise<boolean> {
  const sb = await admin();
  const { data: role } = await sb.from("user_roles").select("id").eq("user_id", userId).eq("role", "admin").maybeSingle();
  if (role) return true;
  const { data: sub } = await sb.from("aura_subscriptions").select("id").eq("user_id", userId).eq("status", "active").in("plan", ["ultra", "flash"])
    .gt("current_period_end", new Date().toISOString()).limit(1).maybeSingle();
  return !!sub;
}

/** Wakes the durable background run; returns false when the background service is unavailable. */
export async function sendMaxEvent(id: string): Promise<boolean> {
  const key = process.env.INNGEST_EVENT_KEY;
  if (!key) return false;
  try {
    const r = await fetch(`https://inn.gs/e/${encodeURIComponent(key)}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "aura/max.run", data: { id } }),
    });
    if (!r.ok) console.error(`[max] background event failed [${r.status}]: ${(await r.text()).slice(0, 200)}`);
    return r.ok;
  } catch (e) {
    console.error("[max] background event error", e);
    return false;
  }
}
