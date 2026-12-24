/**
 * AURA memory engine (Mem0-style), pure functions so they can be tested.
 * Memories are strings tagged "[category] fact (YYYY-MM-DD)" so they stay
 * compatible with existing string storage.
 */
export const MEMORY_CATEGORIES = ["identity", "preference", "project", "decision", "goal", "episode"] as const;
export type MemoryCategory = (typeof MEMORY_CATEGORIES)[number];

export function parseMemory(m: string): { category: MemoryCategory | "fact"; text: string; date?: string } {
  const r = m.match(/^\[(\w+)\]\s*(.*?)(?:\s*\((\d{4}-\d{2}-\d{2})\))?$/s);
  if (!r) return { category: "fact", text: m };
  const c = r[1].toLowerCase() as MemoryCategory;
  return { category: MEMORY_CATEGORIES.includes(c) ? c : "fact", text: r[2], date: r[3] };
}

const INTENT: Array<[RegExp, MemoryCategory[]]> = [
  [/code|bug|error|build|api|database|db|schema|deploy|app|site|react|function|server|program/i, ["project", "decision", "preference"]],
  [/exam|study|class|notes|chapter|syllabus|padh|chaduv|test|marks|subject/i, ["goal", "identity", "episode"]],
  [/plan|future|career|job|goal|want|cheyali|kavali/i, ["goal", "project", "decision"]],
  [/last time|monna|ninna|before|earlier|previous|gurthu|remember/i, ["episode", "project", "decision"]],
];

/**
 * Picks memories for a prompt. Small sets are sent whole so the model itself
 * matches by meaning; large sets are ranked by identity + intent + word overlap + recency.
 */
export function selectMemories(all: string[], query: string, limit = 40): string[] {
  const clean = all.filter((m) => typeof m === "string" && m.trim() && !m.startsWith("[MAX Workspace] "));
  if (clean.length <= limit) return clean;
  const wanted = new Set(INTENT.filter(([re]) => re.test(query)).flatMap(([, c]) => c));
  const q = new Set(query.toLowerCase().match(/[\p{L}\p{M}\p{N}]{3,}/gu) ?? []);
  return clean
    .map((m, i) => {
      const p = parseMemory(m);
      const words = p.text.toLowerCase().match(/[\p{L}\p{M}\p{N}]{3,}/gu) ?? [];
      const overlap = words.filter((w) => q.has(w)).length;
      const s = (p.category === "identity" || /name|language/i.test(p.text) ? 100 : 0)
        + (wanted.has(p.category as MemoryCategory) ? 30 : 0) + overlap * 10 - i * 0.1;
      return { m, s };
    })
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.m);
}

type Msg = { role?: string; content?: unknown };
const textOf = (c: unknown): string =>
  typeof c === "string" ? c : Array.isArray(c) ? c.map((p) => (p as { text?: string })?.text ?? "").join(" ") : "";

/**
 * Working memory: keeps the last `keep` messages verbatim and compresses older
 * turns into a digest so early instructions in long chats are not lost.
 */
export function compressHistory<T extends Msg>(messages: T[], keep = 16): { recent: T[]; digest: string } {
  if (messages.length <= keep) return { recent: messages, digest: "" };
  const older = messages.slice(0, -keep);
  const lines: string[] = [];
  for (const m of older) {
    const t = textOf(m.content).replace(/\s+/g, " ").trim();
    if (!t) continue;
    lines.push(m.role === "user" ? `User: ${t.slice(0, 300)}` : `AURA: ${t.slice(0, 120)}`);
  }
  // First user messages usually carry the core requirements: always keep them.
  const head = lines.slice(0, 4);
  const tail = lines.slice(4).filter((l) => l.startsWith("User:")).slice(-30);
  return { recent: messages.slice(-keep), digest: [...head, ...tail].join("\n").slice(0, 8000) };
}
