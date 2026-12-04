/**
 * Tavily search for MAX research: one call returns ranked sources plus each page's
 * cleaned text, so MAX reads real pages without scraping (free engines throttle).
 * The key is only ever sent to the fixed Tavily endpoint.
 */
import { parseWebPictures, type WebPicture } from "./chatPictures";
export type TavilyHit = { title: string; url: string; snippet: string; raw?: string; pictures?: WebPicture[] };

const ENDPOINT = "https://api.tavily.com/search";
const RAW_CAP = 20_000;

export const tavilyAvailable = () => Boolean(process.env.TAVILY_API_KEY);

/** Turns a Tavily response into safe, capped hits; anything malformed is dropped. */
export function parseTavily(json: unknown, limit = 6): TavilyHit[] {
  const results = (json as { results?: unknown })?.results;
  if (!Array.isArray(results)) return [];
  const out: TavilyHit[] = [];
  for (const r of results as Array<Record<string, unknown>>) {
    const url = typeof r?.url === "string" ? r.url : "";
    let ok = false;
    try { ok = /^https?:$/.test(new URL(url).protocol); } catch { ok = false; }
    if (!ok) continue;
    const title = (typeof r.title === "string" && r.title.trim()) || new URL(url).hostname;
    const snippet = typeof r.content === "string" ? r.content.replace(/\s+/g, " ").trim().slice(0, 600) : "";
    const raw = typeof r.raw_content === "string" && r.raw_content.length > 200 ? r.raw_content.slice(0, RAW_CAP) : undefined;
    out.push({ title: title.slice(0, 200), url, snippet, raw });
    if (out.length >= limit) break;
  }
  const pictures = parseWebPictures((json as { images?: unknown })?.images);
  const first = out[0];
  // Images are search-level results, not photographs attributed to this page.
  if (first && pictures.length) first.pictures = pictures;
  return out;
}

/** Searches with Tavily; returns [] (never throws) when the key is missing or the call fails. */
export async function tavilySearch(query: string, limit = 6, signal?: AbortSignal, includePictures = false): Promise<TavilyHit[]> {
  const key = process.env.TAVILY_API_KEY;
  const q = query.trim().slice(0, 380);
  if (!key || !q) return [];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ query: q, max_results: Math.min(limit + 2, 10), search_depth: "basic", include_raw_content: "markdown", ...(includePictures ? { include_images: true, include_image_descriptions: true } : {}) }),
      signal: signal ? AbortSignal.any([ctrl.signal, signal]) : ctrl.signal,
    });
    if (!res.ok) return [];
    return parseTavily(await res.json(), limit);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
