/**
 * Lightweight web-search grounding.
 *
 * Uses DuckDuckGo's keyless HTML endpoint so grounding works without any extra
 * API key. Results are trimmed to a handful of title + snippet pairs that get
 * injected into the chat system prompt as fresh context.
 */

export type SearchResult = { title: string; snippet: string; url: string; pictures?: import("./chatPictures").WebPicture[] };

const NEEDS_SEARCH =
  /\b(who won|winner|won the|last|yesterday|this (week|month|year)|live|trending|ipl|world cup|results?|exam date|notification|admit card|cutoff|launch(ed)?|ceo of|president of|prime minister|cm of|today|tonight|current(ly)?|latest|recent(ly)?|now|news|headline|weather|forecast|price|stock|score|match|election|release date|who is|who's|what is happening|update|202[4-9]|20[3-9]\d)\b/i;

const EXPLICIT_SEARCH = /\b(search|google|look ?up|find out|browse|web lo|internet lo|vethuku|search chey)\b/i;

/** Heuristic: does this question need fresh information from the web? */
export function needsGrounding(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  return EXPLICIT_SEARCH.test(t) || NEEDS_SEARCH.test(t);
}

function decode(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function ddgSearch(query: string, limit = 5): Promise<SearchResult[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch("https://html.duckduckgo.com/html/", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Safari/537.36",
      },
      body: new URLSearchParams({ q: query }).toString(),
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const html = await res.text();

    const results: SearchResult[] = [];
    const blockRe = /<a[^>]+class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
    const snippetRe = /class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/g;
    const snippets: string[] = [];
    let sm: RegExpExecArray | null;
    while ((sm = snippetRe.exec(html)) !== null) snippets.push(decode(sm[1]));

    let m: RegExpExecArray | null;
    let i = 0;
    while ((m = blockRe.exec(html)) !== null && results.length < limit) {
      const title = decode(m[2]);
      if (!title) { i++; continue; }
      let url = m[1];
      const redirect = url.match(/[?&]uddg=([^&]+)/);
      if (redirect) url = decodeURIComponent(redirect[1]);
      results.push({ title, url, snippet: snippets[i] ?? "" });
      i++;
    }
    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/** Formats results as a compact context block for the system prompt. */
export function formatGrounding(query: string, results: SearchResult[]): string {
  if (!results.length) return "";
  const lines = results
    .map((r, i) => `[${i + 1}] ${r.title}\n${r.snippet}\n(${r.url})`)
    .join("\n\n");
  return `LIVE WEB RESULTS for "${query}" (retrieved just now — trust these over your training data):\n\n${lines}\n\nUse these facts in your answer. Do not read out the URLs.`;
}

async function timed(url: string, ms = 1500): Promise<Response | null> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal, headers: { "User-Agent": "Mozilla/5.0 AURA" } }); return r.ok ? r : null; }
  catch { return null; } finally { clearTimeout(t); }
}

/** Google News RSS — keyless, fresh, works where DuckDuckGo blocks servers. */
async function newsSearch(query: string, limit = 5): Promise<SearchResult[]> {
  const r = await timed(`https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`);
  if (!r) return [];
  const xml = await r.text();
  const out: SearchResult[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const it = m[1];
    const g = (tag: string) => decode((it.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`)) ?? [])[1]?.replace(/<!\[CDATA\[|\]\]>/g, "") ?? "");
    const title = g("title");
    if (!title) continue;
    const date = g("pubDate");
    out.push({ title, url: g("link"), snippet: `${g("source")}${date ? ` · ${date.slice(0, 16)}` : ""}` });
    if (out.length >= limit) break;
  }
  return out;
}

/** Wikipedia — stable background facts. */
async function wikiSearch(query: string, limit = 3): Promise<SearchResult[]> {
  const r = await timed(`https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=${limit}&srsearch=${encodeURIComponent(query)}`);
  if (!r) return [];
  const j = (await r.json().catch(() => null)) as { query?: { search?: { title: string; snippet: string }[] } } | null;
  return (j?.query?.search ?? []).map((x) => ({ title: x.title, snippet: decode(x.snippet), url: `https://en.wikipedia.org/wiki/${encodeURIComponent(x.title.replace(/ /g, "_"))}` }));
}

/** Searches several free sources in parallel and merges unique results. */
const CACHE = new Map<string, { at: number; r: SearchResult[] }>();
export async function webSearch(query: string, limit = 6): Promise<SearchResult[]> {
  const key = query.toLowerCase().trim();
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.r;
  const res = await searchAll(query, limit);
  if (res.length) {
    CACHE.set(key, { at: Date.now(), r: res });
    if (CACHE.size > 200) CACHE.delete(CACHE.keys().next().value!);
  }
  return res;
}

async function searchAll(query: string, limit: number): Promise<SearchResult[]> {
  const [ddg, news, wiki] = await Promise.all([ddgSearch(query, 5), newsSearch(query, 5), wikiSearch(query, 3)]);
  const seen = new Set<string>();
  const merged: SearchResult[] = [];
  const max = Math.max(ddg.length, news.length, wiki.length);
  for (let i = 0; i < max; i++) for (const r of [ddg[i], news[i], wiki[i]]) {
    if (!r || !r.url) continue;
    const k = r.title.toLowerCase().slice(0, 60);
    if (seen.has(k)) continue;
    seen.add(k);
    merged.push(r);
  }
  return merged.slice(0, limit);
}
