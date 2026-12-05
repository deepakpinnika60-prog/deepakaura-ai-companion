const IMG_LINE = /^\s*!\[[^\]]*\]\(https:\/\/[^\s)]+\)\s*$/;

/**
 * Repairs image Markdown models break: a URL with "(...)" (Wikipedia file names) or a URL
 * pushed onto the next line showed as raw "![alt](" + an orange link. Idempotent.
 */
export function repairImageMarkdown(text: string): string {
  let out = "";
  let idx = 0;
  while (idx < text.length) {
    const start = text.indexOf("![", idx);
    if (start < 0) { out += text.slice(idx); break; }
    out += text.slice(idx, start);
    const close = text.indexOf("](", start);
    if (close < 0 || text.slice(start, close).includes("\n")) { out += "!["; idx = start + 2; continue; }
    const from = close + 2;
    let depth = 1;
    let end = -1;
    for (let i = from; i < text.length && i < from + 2000; i++) {
      const ch = text[i];
      if (ch === "(") depth++;
      else if (ch === ")") { depth--; if (depth === 0) { end = i; break; } }
    }
    const inner = end >= 0 ? text.slice(from, end).trim() : "";
    // Only a single URL (possibly split by line breaks) is rewritten; anything else is left as written.
    if (end < 0 || !/^https:\/\/\S+$/.test(inner.replace(/\s+/g, ""))) { out += text.slice(start, from); idx = from; continue; }
    out += `![${text.slice(start + 2, close)}](${inner.replace(/\s+/g, "").replace(/\(/g, "%28").replace(/\)/g, "%29")})`;
    idx = end + 1;
  }
  return out;
}
const HEADING = /^\s{0,3}#{1,6}\s+\S/;

/**
 * ChatGPT layout: the first (up to three) web pictures always sit right under the
 * answer's title as one mosaic, wherever the model happened to write them.
 * Later pictures stay inline. Fenced code is never touched.
 */
export function heroPicturesFirst(text: string, max = 3): string {
  const lines = repairImageMarkdown(text).split("\n");
  const picks: number[] = [];
  let fence = false;
  // ChatGPT layout: pictures under a later section heading are concept diagrams and stay
  // there; only pictures before any section (or a trailing run at the very end) become the hero.
  let headings = 0;
  const lastText = lines.reduce((at, l, i) => (l.trim() && !IMG_LINE.test(l) ? i : at), -1);
  lines.forEach((line, i) => {
    if (/^\s*```/.test(line)) fence = !fence;
    else if (!fence && HEADING.test(line)) headings++;
    else if (!fence && picks.length < max && IMG_LINE.test(line) && (headings <= 1 || i > lastText)) picks.push(i);
  });
  if (!picks.length) return text;
  const hero = picks.map((i) => lines[i]!.trim());
  const rest = lines.filter((_, i) => !picks.includes(i));
  const first = rest.findIndex((l) => l.trim());
  const at = first >= 0 && HEADING.test(rest[first]!) ? first + 1 : Math.max(first, 0);
  const merged = [...rest.slice(0, at), "", ...hero, "", ...rest.slice(at)].join("\n");
  return merged.replace(/\n{3,}/g, "\n\n");
}

/**
 * Models often ignore picture instructions. When pictures were retrieved but the
 * answer embeds none, return Markdown for up to three of them so the reply still
 * shows a mosaic (RichAnswer moves them under the title). Empty when not needed.
 */
export function missingPictureMarkdown(answer: string, pictures: { url: string; description: string }[], max = 3): string {
  if (!pictures.length || /!\[[^\]]*\]\(https:\/\//.test(answer)) return "";
  const caption = (d: string) => d.replace(/[[\]()\n]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Picture";
  return `\n\n${pictures.slice(0, max).map(p => `![${caption(p.description)}](${p.url.replace(/\(/g, "%28").replace(/\)/g, "%29")})`).join("\n")}\n`;
}

const STOP = new Set(["the", "of", "and", "in", "a", "an", "to", "for", "on", "with", "its", "how", "what", "why", "role", "diagram", "structure", "experiment", "photo", "types", "uses", "key"]);
// \p{M} keeps Telugu vowel signs inside words; only Latin words are suffix-trimmed.
const stems = (s: string) => s.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(w => w.length > 2 && !STOP.has(w)).map(w => (/^[a-z0-9]+$/.test(w) ? w.slice(0, Math.max(4, w.length - 3)) : w));

/** True when a heading/title shares a real word stem with the concept ("Atomic orbital" ↔ "Role in Atoms"). */
export function titleMatches(concept: string, title: string): boolean {
  const t = stems(title);
  const c = stems(concept);
  if (!c.length) return true;
  return c.some(w => t.some(x => x.startsWith(w) || w.startsWith(x)));
}

export type ConceptPicture = { role: "hero" | "diagram" | "card"; concept: string; url: string; caption: string };
const ANCHOR = /\n*<!--aura-pics (\[[\s\S]*?\])-->\s*$/;
/** Removes the hidden picture-layout marker (copy, speech, export, model history). */
export const stripConceptAnchor = (text: string) => text.replace(ANCHOR, "");

/** Trailing hidden marker carrying concept pictures the answer did not embed; the page places them. */
export function conceptAnchor(_answer: string, pics: ConceptPicture[]): string {
  // All of them: the page re-places even pictures the model embedded, since models dump them at the end.
  return pics.length ? `\n\n<!--aura-pics ${JSON.stringify(pics).replace(/-->/g, "")}-->` : "";
}

/**
 * Block anchoring (models ignore picture instructions): put each concept picture under
 * the heading/paragraph/list item about that concept — hero after the intro, diagrams
 * under their section, cards as list thumbnails. Pictures with no matching text are dropped.
 */
export function placeConceptPictures(text: string): string {
  const m = text.match(ANCHOR);
  if (!m) return text;
  let pics: ConceptPicture[] = [];
  try { pics = (JSON.parse(m[1]!) as ConceptPicture[]).filter(p => typeof p?.url === "string" && /^https:\/\//.test(p.url)); } catch { /* unreadable marker */ }
  const bare = (u: string) => u.split("?")[0]!;
  const urls = new Set(pics.map(p => bare(p.url)));
  // Drop the model's own standalone copies of these pictures; they get re-placed below by concept.
  const lines = repairImageMarkdown(text.replace(ANCHOR, "")).split("\n").filter(l => { const u = l.match(IMG_LINE) && l.match(/\]\((https:\/\/[^\s)]+)\)/)?.[1]; return !(u && urls.has(bare(u))); });
  const img = (p: ConceptPicture) => `![${(p.caption || p.concept).replace(/[[\]()\n]/g, " ").slice(0, 80)}](${p.url.replace(/\(/g, "%28").replace(/\)/g, "%29")})`;
  const inFence: boolean[] = [];
  let f = false;
  lines.forEach((l, i) => { if (/^\s*```/.test(l)) f = !f; inFence[i] = f; });
  const after = new Map<number, string[]>();
  const used = new Set<number>();
  const endOfParagraph = (i: number) => { let j = i + 1; while (j < lines.length && !lines[j]!.trim()) j++; while (j + 1 < lines.length && lines[j + 1]!.trim() && !HEADING.test(lines[j + 1]!)) j++; return j < lines.length ? j : i; };
  // Last line of the paragraph that starts at i (hero/diagram go right after it).
  const paragraphEnd = (i: number) => { let j = i; while (j + 1 < lines.length && lines[j + 1]!.trim() && !HEADING.test(lines[j + 1]!)) j++; return j; };
  const add = (i: number, s: string) => after.set(i, [...(after.get(i) ?? []), s]);
  const firstSection = lines.findIndex((l, i) => i > 0 && HEADING.test(l));
  const hasImage = lines.slice(0, firstSection < 0 ? lines.length : firstSection).some(l => IMG_LINE.test(l));
  for (const p of pics) {
    if (p.role === "hero") {
      if (hasImage) continue;
      const first = lines.findIndex((l, i) => l.trim() && !inFence[i] && !HEADING.test(l));
      if (first >= 0) add(paragraphEnd(first), img(p));
    } else if (p.role === "card") {
      const i = lines.findIndex((l, n) => !inFence[n] && !used.has(n) && /^\s*(?:[-*]|\d+\.)\s+(?!!\[)\S/.test(l) && titleMatches(p.concept, (l.match(/\*\*([^*]+)\*\*/)?.[1] ?? l.split(/[:—-]/).slice(0, 2).join(" ")).slice(0, 80)));
      if (i >= 0) { used.add(i); lines[i] = lines[i]!.replace(/^(\s*(?:[-*]|\d+\.)\s+)/, `$1${img(p)} `); }
    } else {
      let i = lines.findIndex((l, n) => !inFence[n] && !used.has(n) && HEADING.test(l) && titleMatches(p.concept, l));
      if (i >= 0) { used.add(i); add(endOfParagraph(i), img(p)); continue; }
      i = lines.findIndex((l, n) => !inFence[n] && !used.has(n) && l.trim() && !HEADING.test(l) && !/^\s*(?:[-*]|\d+\.)\s/.test(l) && titleMatches(p.concept, l) && stems(p.concept).every(w => stems(l).some(x => x.startsWith(w))));
      if (i >= 0) { used.add(i); add(paragraphEnd(i), img(p)); }
    }
  }
  return lines.flatMap((l, i) => (after.has(i) ? [l, "", ...after.get(i)!, ""] : [l])).join("\n").replace(/\n{3,}/g, "\n\n");
}
