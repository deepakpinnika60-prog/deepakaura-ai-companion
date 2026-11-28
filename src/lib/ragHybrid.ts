/**
 * Deep retrieval helpers (pure, browser-safe): turn a question into an exact-word search,
 * fuse exact-word and meaning results, and stitch neighbouring pieces into one passage.
 * Exact words find names, invoice numbers and IDs that meaning search misses.
 */

const STOP = new Set(("the a an and or of to in on for with is are was were be been it this that these those what which who whom how why when where " +
  "do does did can could should would will my me i you your we our they their them from by at as about into than then there here please tell give " +
  "show find get all any some more most much many also just only not no yes ok chey cheyi cheppu enti emiti ela").split(" "));

/** OR-query of the meaningful words (letters/digits of any script), safe for Postgres to_tsquery. */
export function keywordQuery(text: string, max = 14): string {
  const words = (text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu) ?? [])
    .filter((w) => (w.length > 2 || /\d/.test(w)) && !STOP.has(w));
  return [...new Set(words)].slice(0, max).join(" | ");
}

export type Hit = { id: string; source: string; index: number; content: string };

/** Reciprocal-rank fusion: a piece found by both searches ranks above one found by only one. */
export function fuseHits(lists: Hit[][], k = 6): Hit[] {
  const score = new Map<string, { hit: Hit; s: number }>();
  for (const list of lists) {
    list.forEach((h, rank) => {
      const cur = score.get(h.id);
      const add = 1 / (60 + rank);
      if (cur) { cur.s += add; if (cur.hit.index < 0 && h.index >= 0) cur.hit = h; }
      else score.set(h.id, { hit: h, s: add });
    });
  }
  return [...score.values()].sort((a, b) => b.s - a.s).slice(0, k).map((v) => v.hit);
}

/** Joins a hit with the pieces right before and after it (same document), in reading order. */
export function expandPassage(hit: Hit, neighbours: Hit[], max = 3600): string {
  const near = neighbours.filter((n) => n.source === hit.source && Math.abs(n.index - hit.index) === 1 && n.id !== hit.id);
  const parts = [...near, hit].sort((a, b) => a.index - b.index).map((p) => p.content.trim());
  const joined = parts.join("\n");
  if (joined.length <= max) return joined;
  // Keep the hit itself whole and trim the context around it evenly.
  const room = Math.max(0, max - hit.content.length);
  const before = near.find((n) => n.index < hit.index)?.content ?? "";
  const after = near.find((n) => n.index > hit.index)?.content ?? "";
  return [before.slice(-Math.floor(room / 2)), hit.content, after.slice(0, Math.ceil(room / 2))].filter(Boolean).join("\n").slice(0, max);
}
