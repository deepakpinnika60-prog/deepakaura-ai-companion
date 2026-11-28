/**
 * MAX SELF — the self-evolving layer. Everything lives as tagged rows in the user's own memories:
 *  [MAX Skill: name]     a tool MAX wrote, tested on its computer and kept for reuse
 *  [MAX Lesson]          a rule MAX learned from a finished/failed task (used in every plan)
 *  [MAX Proposal]        a bigger self-improvement MAX suggests — waits for the user's Approve
 */
export const SKILL_PREFIX = "[MAX Skill: ";
export const LESSON_TAG = "[MAX Lesson]";
export const PROPOSAL_TAG = "[MAX Proposal]";
export const MAX_SKILLS = 40;
export const MAX_LESSONS = 60;

export const isSelfRow = (c: string) => c.startsWith(SKILL_PREFIX) || c.startsWith(LESSON_TAG) || c.startsWith(PROPOSAL_TAG);
export const skillRow = (name: string, purpose: string, code: string) =>
  `${SKILL_PREFIX}${name.replace(/[\]\n]/g, " ").trim().slice(0, 60)}]\n${purpose.replace(/\n/g, " ").slice(0, 200)}\n---\n${code.slice(0, 6000)}`;

export function parseSkill(c: string): { name: string; purpose: string; code: string } | null {
  if (!c.startsWith(SKILL_PREFIX)) return null;
  const end = c.indexOf("]");
  const name = c.slice(SKILL_PREFIX.length, end).trim();
  const rest = c.slice(end + 1).replace(/^\n/, "");
  const cut = rest.indexOf("\n---\n");
  if (!name || cut < 0) return null;
  return { name, purpose: rest.slice(0, cut), code: rest.slice(cut + 5) };
}

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z\u0C00-\u0C7F]{4,}/g) ?? []);
/** Skills whose name/purpose share the most words with the goal; skills with no overlap are never sent. */
export function pickSkills(goal: string, rows: string[], n = 3) {
  const g = words(goal);
  return rows.map(parseSkill).filter((s): s is NonNullable<typeof s> => !!s)
    .map((s) => ({ s, score: [...words(`${s.name} ${s.purpose}`)].filter((w) => g.has(w)).length }))
    .filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, n).map((x) => x.s);
}

export type Reflection = { lessons: string[]; proposal: { title: string; why: string; change: string } | null };
export const REFLECT_PROMPT = `You are MAX's self-improvement critic. Study one finished task run (goal, step log with retries/failures, the user's mid-task corrections, final result).
Return ONLY JSON: {"lessons": ["..."], "proposal": null | {"title": "...", "why": "...", "change": "..."}}
- lessons: 0-3 short, reusable, GENERAL rules (max 160 chars each) that would have made this run faster or better next time — e.g. which sources worked, what the user corrected, a format the user wants, a site quirk. No facts about this one task, no duplicates of KNOWN LESSONS. Empty list if nothing new was learned.
- proposal: only when something structural failed again and again (a missing tool, a step type that keeps failing): a concrete improvement to MAX itself. Otherwise null.`;

/** Accepts messy model output; anything unreadable becomes "nothing learned" so a bad critic never breaks a task. */
export function parseReflection(text: string, known: string[] = []): Reflection {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return { lessons: [], proposal: null };
  try {
    const j = JSON.parse(m[0]) as { lessons?: unknown; proposal?: unknown };
    const seen = new Set(known.map((k) => k.toLowerCase().trim()));
    const lessons = (Array.isArray(j.lessons) ? j.lessons : [])
      .filter((l): l is string => typeof l === "string" && l.trim().length >= 12)
      .map((l) => l.trim().replace(/\s+/g, " ").slice(0, 160))
      .filter((l) => !seen.has(l.toLowerCase())).slice(0, 3);
    const p = j.proposal as Record<string, unknown> | null;
    const proposal = p && typeof p.title === "string" && typeof p.change === "string" && p.title.trim()
      ? { title: p.title.trim().slice(0, 100), why: String(p.why ?? "").slice(0, 400), change: p.change.trim().slice(0, 1500) } : null;
    return { lessons, proposal };
  } catch { return { lessons: [], proposal: null }; }
}

export const proposalRow = (p: NonNullable<Reflection["proposal"]>) => `${PROPOSAL_TAG} ${p.title}\nWhy: ${p.why}\nChange: ${p.change}`;
export function parseProposal(c: string) {
  if (!c.startsWith(PROPOSAL_TAG)) return null;
  const [head, ...rest] = c.slice(PROPOSAL_TAG.length).trim().split("\n");
  const body = rest.join("\n");
  return { title: head.trim(), why: body.match(/Why: ([\s\S]*?)(?:\nChange:|$)/)?.[1]?.trim() ?? "", change: body.match(/Change: ([\s\S]*)$/)?.[1]?.trim() ?? "" };
}
/** Approving a proposal starts an Engineer task that designs, builds and tests it. */
export const proposalGoal = (p: { title: string; why: string; change: string }) =>
  `[Engineer] Self-improvement for MAX: ${p.title}. Why: ${p.why}. Build and test this as working code on your computer, show the results, and list exactly what to change: ${p.change}`;

export function selfContext(lessons: string[], skills: ReturnType<typeof pickSkills>) {
  let out = "";
  if (lessons.length) out += `\nLESSONS MAX LEARNED FROM EARLIER TASKS (follow them; they came from real runs and the user's corrections):\n${lessons.map((l) => `- ${l.slice(LESSON_TAG.length).trim()}`).join("\n")}`;
  if (skills.length) out += `\nMAX'S OWN TESTED TOOLS (Python it wrote and verified before — reuse or adapt instead of starting from zero):\n${skills.map((s) => `### ${s.name}: ${s.purpose}\n\`\`\`python\n${s.code.slice(0, 2500)}\n\`\`\``).join("\n")}`;
  return out;
}
