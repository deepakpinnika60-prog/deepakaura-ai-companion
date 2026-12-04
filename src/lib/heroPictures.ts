const IMG_LINE = /^\s*!\[[^\]]*\]\(https:\/\/[^\s)]+\)\s*$/;
const HEADING = /^\s{0,3}#{1,6}\s+\S/;

/**
 * ChatGPT layout: the first (up to three) web pictures always sit right under the
 * answer's title as one mosaic, wherever the model happened to write them.
 * Later pictures stay inline. Fenced code is never touched.
 */
export function heroPicturesFirst(text: string, max = 3): string {
  const lines = text.split("\n");
  const picks: number[] = [];
  let fence = false;
  lines.forEach((line, i) => {
    if (/^\s*```/.test(line)) fence = !fence;
    else if (!fence && picks.length < max && IMG_LINE.test(line)) picks.push(i);
  });
  if (!picks.length) return text;
  const hero = picks.map((i) => lines[i]!.trim());
  const rest = lines.filter((_, i) => !picks.includes(i));
  const first = rest.findIndex((l) => l.trim());
  const at = first >= 0 && HEADING.test(rest[first]!) ? first + 1 : Math.max(first, 0);
  const merged = [...rest.slice(0, at), "", ...hero, "", ...rest.slice(at)].join("\n");
  return merged.replace(/\n{3,}/g, "\n\n");
}
