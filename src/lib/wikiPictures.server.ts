/**
 * Keyless, reliable answer pictures: the lead photo of the best-matching Wikipedia
 * articles for the question's subject. Scraped search thumbnails were often logos,
 * ads or broken links; article lead images are relevant, high-res and hot-linkable.
 */
import type { WebPicture } from "./chatPictures";

const FILLER = /\b(please|pls|tell|me|us|about|what|whats|what's|is|are|was|were|who|explain|describe|define|give|show|info|information|details|on|of|the|a|an|in|telugu|english|briefly|detail|detailed|simple|words|can|you|do|does|know|something|some)\b/gi;

/** "tell me about house?" → "house". Telugu text keeps its words (filler suffixes dropped). */
export function pictureSubject(query: string): string {
  const q = query.replace(/[?!.,"'“”]/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
  const te = q.replace(/(గురించి|చెప్పు|చెప్పండి|అంటే|ఏమిటి|ఏంటి|వివరించు|వివరించండి|తెలుసా)/g, " ").replace(/\s+/g, " ").trim();
  const en = te.replace(FILLER, " ").replace(/\s+/g, " ").trim();
  return (en || te).slice(0, 80);
}

// Rendered diagrams (".svg/960px-x.svg.png") are kept — cloud computing, cells, circuits are all SVG on Wikipedia.
const JUNK = /(logo|icon|flag_of|symbol|signature|map_of|locator|coat_of_arms|\.svg(?:\?|$))/i;
/** Wikipedia file names contain "(...)", which breaks Markdown image links. */
export const safeImgUrl = (u: string) => u.replace(/\(/g, "%28").replace(/\)/g, "%29");

async function search(host: string, subject: string, signal?: AbortSignal): Promise<WebPicture[]> {
  const url = `https://${host}/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=6&gsrsearch=${encodeURIComponent(subject)}&prop=pageimages|description&piprop=thumbnail&pithumbsize=900`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const res = await fetch(url, { headers: { "User-Agent": "AURA/1.0 (https://auramax.space)" }, signal: signal ? AbortSignal.any([ctrl.signal, signal]) : ctrl.signal });
    if (!res.ok) return [];
    const pages = Object.values(((await res.json()) as { query?: { pages?: Record<string, { index?: number; title?: string; description?: string; thumbnail?: { source?: string } }> } }).query?.pages ?? {});
    return pages
      .sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
      .filter(p => p.thumbnail?.source?.startsWith("https://") && !JUNK.test(p.thumbnail.source))
      .map(p => ({ url: safeImgUrl(p.thumbnail!.source!), description: `${p.title ?? subject}${p.description ? ` — ${p.description}` : ""}`.slice(0, 300) }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/** Up to `max` distinct pictures; never throws. Telugu questions also try Telugu Wikipedia. */
export async function wikiPictures(query: string, max = 6, signal?: AbortSignal): Promise<WebPicture[]> {
  const subject = pictureSubject(query);
  if (!subject) return [];
  const hosts = /[\u0C00-\u0C7F]/.test(subject) ? ["te.wikipedia.org", "en.wikipedia.org"] : ["en.wikipedia.org"];
  for (const host of hosts) {
    const found = await search(host, subject, signal);
    if (!found.length) continue;
    // Only the best-matching article: other search hits drift off-topic (Saturn → Saturn V rocket).
    const top = found[0]!;
    const title = top.description.split(" — ")[0]!;
    const more = await articlePhotos(host, title, signal);
    // Each gallery photo keeps its own name (Borra caves, Coffee museum…) so the model can put it under the matching section.
    return [top, ...more.filter(m => !sameFile(m.url, top.url)).map(m => ({ ...m, description: `${m.description} (${title})`.slice(0, 300) }))].slice(0, max);
  }
  return [];
}

const fileOf = (u: string) => {
  const path = decodeURIComponent(u.split("?")[0] ?? u);
  return (path.split("/").find(seg => /\.(jpe?g|png|webp|svg)$/i.test(seg)) ?? path).replace(/^\d+px-/, "").toLowerCase();
};

/** "File:Inside_borra_caves.jpg" → "Inside borra caves", so the model knows what each photo shows. */
export function photoName(fileTitle: string): string {
  return decodeURIComponent(fileTitle).replace(/^File:/i, "").replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}
const sameFile = (a: string, b: string) => fileOf(a) === fileOf(b);

/** More photos from inside the same article (its own gallery), so the mosaic stays on one subject. */
async function articlePhotos(host: string, title: string, signal?: AbortSignal): Promise<WebPicture[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3000);
  try {
    const res = await fetch(`https://${host}/api/rest_v1/page/media-list/${encodeURIComponent(title.replace(/ /g, "_"))}`, { headers: { "User-Agent": "AURA/1.0 (https://auramax.space)" }, signal: signal ? AbortSignal.any([ctrl.signal, signal]) : ctrl.signal });
    if (!res.ok) return [];
    const items = ((await res.json()) as { items?: Array<{ type?: string; title?: string; caption?: { text?: string }; srcset?: Array<{ src?: string }> }> }).items ?? [];
    return items
      .filter(i => i.type === "image" && i.title && !JUNK.test(i.title) && /\.(jpe?g|webp|png|svg)$/i.test(i.title))
      .map(i => ({ src: i.srcset?.[i.srcset.length - 1]?.src ?? "", name: photoName(i.title!), caption: (i.caption?.text ?? "").replace(/\s+/g, " ").trim() }))
      .filter(i => i.src)
      .map(i => ({ url: safeImgUrl(i.src.startsWith("//") ? `https:${i.src}` : i.src), description: i.caption && i.caption.toLowerCase() !== i.name.toLowerCase() ? `${i.name}: ${i.caption}` : i.name }))
      .filter(i => i.url.startsWith("https://"))
      .filter((i, n, all) => all.findIndex(o => sameFile(o.url, i.url)) === n)
      .slice(0, 8);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/** Drops scraped thumbnails that are obviously logos/icons. */
export const usablePicture = (p: WebPicture) => !JUNK.test(p.url);
