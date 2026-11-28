import { createFileRoute } from "@tanstack/react-router";

// Public image resolver: returns a picture that truly matches the topic.
// 1) Wikipedia article images for the exact concept (diagrams + real photos),
// 2) Wikipedia title search for the closest article,
// 3) a neutral topic card (SVG) — never random stock photos.
// Read-only, no private data; inputs are length-limited.
const UA = { "User-Agent": "AURA-Assistant/1.0 (https://aura-si.lovable.app; contact@aura.si)" };
const NOISE =
  /\b(labell?ed|educational|diagram|infographic|chart|illustration|vector|colou?rful|white background|real|close-?up|photo|photograph|picture|image|professional|studio|hd|4k|high quality|showing|of|the|a|an|with|and|for|in|on|at|process|step|simple|detailed|cartoon|style)\b/gi;

function clean(q: string): string {
  return q.replace(/[^\p{L}\p{M}\p{N}\s-]/gu, " ").replace(NOISE, " ").replace(/\s+/g, " ").trim();
}

async function getJson(url: string): Promise<any | null> {
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(6000) });
    if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) return null;
    return await r.json();
  } catch {
    return null;
  }
}

const abs = (s: string) => (s.startsWith("//") ? "https:" + s : s);

const SCI = ["(wave_propagation)", "(physics)", "(optics)", "(chemistry)", "(biology)", "(science)"];
const cache = new Map<string, string[]>();

async function summaryImages(key: string): Promise<{ imgs: string[]; dis: boolean }> {
  const sum = await getJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(key)}`);
  if (sum?.type === "disambiguation") return { imgs: [], dis: true };
  const out = [sum?.originalimage?.source, sum?.thumbnail?.source].filter(Boolean).map(abs);
  return { imgs: [...new Set(out)], dis: false };
}

// Images for one concept: exact title, singular form, then science-sense pages for ambiguous words.
async function articleImages(title: string): Promise<string[]> {
  const base = title.trim().replace(/ /g, "_");
  if (cache.has(base.toLowerCase())) return cache.get(base.toLowerCase())!;
  const keys = [base];
  const m = base.match(/^(.*?)(ies|es|s)$/i);
  if (m && base.length > 4) {
    keys.push(m[2].toLowerCase() === "ies" ? m[1] + "y" : base.slice(0, -1));
    if (m[2].toLowerCase() === "es") keys.push(m[1]);
  }
  let found: string[] = [];
  for (const k of keys) {
    const r = await summaryImages(k);
    if (r.imgs.length) { found = r.imgs; break; }
    if (r.dis) {
      for (const s of [...SCI.map((x) => `${k}_${x}`), `Wave_${k.toLowerCase()}`]) {
        const r2 = await summaryImages(s);
        if (r2.imgs.length) { found = r2.imgs; break; }
      }
      if (found.length) break;
    }
  }
  if (cache.size > 500) cache.clear();
  cache.set(base.toLowerCase(), found);
  return found;
}

async function searchTitles(q: string): Promise<string[]> {
  const j = await getJson(`https://en.wikipedia.org/w/rest.php/v1/search/title?q=${encodeURIComponent(q)}&limit=3`);
  return (j?.pages ?? []).map((p: { title: string }) => p.title);
}

async function commonsImages(q: string): Promise<string[]> {
  const key = "c:" + q.toLowerCase();
  if (cache.has(key)) return cache.get(key)!;
  const j = await getJson(
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q + " filetype:bitmap|drawing")}&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url|mime&iiurlwidth=800&format=json`,
  );
  const pages = Object.values(j?.query?.pages ?? {}) as { index?: number; imageinfo?: { thumburl?: string; url?: string; mime?: string }[] }[];
  const out = pages
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map((p) => p.imageinfo?.[0])
    .filter((ii) => ii && /^image\//.test(ii.mime ?? "image/"))
    .map((ii) => ii!.thumburl || ii!.url)
    .filter(Boolean) as string[];
  cache.set(key, out);
  return out;
}

/** Full-text Wikipedia search (en or te) → lead images of the top matching articles. */
async function wikiSearchImages(q: string): Promise<string[]> {
  const lang = /[\u0C00-\u0C7F]/.test(q) ? "te" : "en";
  const key = `ws:${lang}:${q.toLowerCase()}`;
  if (cache.has(key)) return cache.get(key)!;
  const j = await getJson(
    `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=4&prop=pageimages&piprop=thumbnail&pithumbsize=900&format=json`,
  );
  const pages = Object.values(j?.query?.pages ?? {}) as { index?: number; title?: string; thumbnail?: { source?: string } }[];
  const out = pages
    .filter((p) => !/disambiguation|outline of|list of/i.test(p.title ?? ""))
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map((p) => p.thumbnail?.source)
    .filter(Boolean)
    .map((s) => abs(s!));
  cache.set(key, out);
  return out;
}

/** Non-English (Telugu) query → te.wikipedia search → Wikidata → English article title. */
async function englishTitle(q: string): Promise<string | null> {
  if (!/[\u0C00-\u0C7F]/.test(q)) return null;
  const key = `en:${q}`;
  if (cache.has(key)) return cache.get(key)![0] ?? null;
  const s = await getJson(
    `https://te.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=2&prop=pageprops&ppprop=wikibase_item&format=json`,
  );
  const pages = Object.values(s?.query?.pages ?? {}) as { index?: number; pageprops?: { wikibase_item?: string } }[];
  const qid = pages.sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map((p) => p.pageprops?.wikibase_item).find(Boolean);
  let title: string | null = null;
  if (qid) {
    const w = await getJson(
      `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&props=sitelinks&sitefilter=enwiki&format=json`,
    );
    title = w?.entities?.[qid]?.sitelinks?.enwiki?.title ?? null;
  }
  cache.set(key, title ? [title] : []);
  return title;
}

/** Openverse web image search; keep only results whose title verifies every key word. */
async function verifiedWebImages(q: string): Promise<string[]> {
  const key = `ov:${q.toLowerCase()}`;
  if (cache.has(key)) return cache.get(key)!;
  const words = q.toLowerCase().split(" ").filter((w) => w.length > 2);
  const j = await getJson(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=12&mature=false`);
  const out = ((j?.results ?? []) as { title?: string; url?: string; thumbnail?: string }[])
    .filter((r) => {
      const t = (r.title ?? "").toLowerCase();
      return words.length > 0 && words.every((w) => t.includes(w.replace(/s$/, "")));
    })
    .map((r) => r.url || r.thumbnail)
    .filter(Boolean) as string[];
  cache.set(key, out);
  return out;
}

async function proxy(url: string): Promise<Response | null> {
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(10000) });
    const ct = r.headers.get("content-type") || "";
    if (!r.ok || !ct.startsWith("image/")) return null;
    return new Response(r.body, {
      status: 200,
      headers: { "Content-Type": ct, "Cache-Control": "public, max-age=604800", "Access-Control-Allow-Origin": "*" },
    });
  } catch {
    return null;
  }
}

function card(topic: string, w: number, h: number): Response {
  const t = topic.replace(/[<>&"']/g, "").slice(0, 40) || "AURA";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1e293b"/><stop offset="1" stop-color="#334155"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><text x="50%" y="50%" fill="#e2e8f0" font-family="system-ui,sans-serif" font-size="${Math.round(Math.min(w / Math.max(8, t.length * 0.62), Math.min(w, h) / 9))}" text-anchor="middle" dominant-baseline="middle">${t}</text></svg>`;
  return new Response(svg, {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=3600", "Access-Control-Allow-Origin": "*" },
  });
}

export const Route = createFileRoute("/api/public/img")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const raw = (url.searchParams.get("q") || "").slice(0, 200);
        const w = Math.min(1600, Math.max(200, Number(url.searchParams.get("w")) || 1000));
        const h = Math.min(1600, Math.max(120, Number(url.searchParams.get("h")) || Math.round(w * 0.66)));
        const i = Math.abs(Number(url.searchParams.get("i")) || 0);
        const topic = clean(raw);
        if (!topic) return card(raw, w, h);

        // Exact concept first, then shorter forms, then closest article titles.
        const words = topic.split(" ");
        const tries = [topic, words.slice(0, 3).join(" "), words.slice(0, 2).join(" ")].filter(
          (x, k, a) => x && a.indexOf(x) === k,
        );
        const en = await englishTitle(topic);
        if (en) tries.unshift(en);
        const seen = new Set<string>();
        for (const pass of [tries, null]) {
          const titles = pass ?? (await searchTitles(topic));
          for (const t of titles) {
            if (seen.has(t.toLowerCase())) continue;
            seen.add(t.toLowerCase());
            const imgs = await articleImages(t);
            for (let k = 0; k < Math.min(imgs.length, 3); k++) {
              const res = await proxy(imgs[(i + k) % imgs.length]);
              if (res) return res;
            }
          }
        }
        // No exact article image: use the keyless illustration service. This route is public
        // (plain <img> tags), so it must never call a paid image account.
        // Keyless backup drawing service so concepts still get a relevant picture.
        const pol = await proxy(
          `https://image.pollinations.ai/prompt/${encodeURIComponent(`Clear educational textbook diagram of ${en || topic}, centered, white background, flat colorful illustration, no text`)}?width=${w}&height=${h}&seed=${i + 7}&nologo=true`,
        );
        if (pol) return pol;
        // No real image: 404 so the app shows its own themed topic tile (never a dark empty box).
        if (url.searchParams.get("card") === "1") return card(topic, w, h);
        return new Response("no image", { status: 404, headers: { "Cache-Control": "public, max-age=600" } });
      },
    },
  },
});
