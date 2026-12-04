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
  return `\n\n${pictures.slice(0, max).map(p => `![${caption(p.description)}](${p.url})`).join("\n")}\n`;
}
