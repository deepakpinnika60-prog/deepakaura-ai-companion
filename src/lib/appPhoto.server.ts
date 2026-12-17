/**
 * Finds real, freely licensed photographs of a subject for prompt-built apps.
 * Keyless public sources only (Openverse, Wikimedia Commons, Wikipedia), so this never spends
 * paid quota and needs no sign-in. Only fixed hosts are contacted; the subject is the only input.
 */
import { usablePhotos, type PhotoCandidate } from "./appPhoto";

const UA = { "User-Agent": "AURA/1.0 (https://auramax.space)" };
const WIKIMEDIA = /^(upload|thumb)\.wikimedia\.org$/;
const STOCK = /^(live\.staticflickr\.com|cdn\.stocksnap\.io|images\.rawpixel\.com)$/;

type Found = { urls: string[]; at: number };
const cache = new Map<string, Found>();
const KEEP_MS = 6 * 60 * 60 * 1000;

async function json(url: string, signal: AbortSignal): Promise<unknown> {
  try {
    const res = await fetch(url, { headers: UA, signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]) });
    if (!res.ok) { await res.body?.cancel().catch(() => {}); return null; }
    return await res.json();
  } catch {
    return null;
  }
}

type CommonsPage = { index?: number; title?: string; imageinfo?: { thumburl?: string; mime?: string; width?: number; height?: number }[] };

async function commons(subject: string, width: number, signal: AbortSignal): Promise<string[]> {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=30&gsrsearch=${encodeURIComponent(`${subject} filetype:bitmap`)}&prop=imageinfo&iiprop=url%7Cmime%7Csize&iiurlwidth=${width}`;
  const data = (await json(url, signal)) as { query?: { pages?: Record<string, CommonsPage> } } | null;
  const pages = Object.values(data?.query?.pages ?? {}).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
  const found: PhotoCandidate[] = pages.flatMap((page) => {
    const info = page.imageinfo?.[0];
    return info?.thumburl ? [{ url: info.thumburl.split("?")[0] ?? info.thumburl, title: page.title ?? "", ...(info.mime ? { mime: info.mime } : {}), ...(info.width && info.height ? { width: info.width, height: info.height } : {}) }] : [];
  });
  return usablePhotos(found, WIKIMEDIA);
}

async function wikipedia(subject: string, signal: AbortSignal): Promise<string[]> {
  const { wikiPictures } = await import("./wikiPictures.server");
  const found = await wikiPictures(subject, 8, signal);
  // Article thumbnails come back small; ask the same host for the standard 500px size instead.
  const sized = (url: string) => (url.split("?")[0] ?? url).replace(/\/(\d+)px-([^/]+)$/, (all, px: string, name: string) => (Number(px) < 500 ? `/500px-${name}` : all));
  return usablePhotos(found.map((p) => ({ url: sized(p.url), title: p.description })), WIKIMEDIA);
}

/** Openverse photographs (Flickr, StockSnap, rawpixel): the best-looking keyless source, with a daily allowance per server address. */
async function openverse(subject: string, width: number, signal: AbortSignal): Promise<string[]> {
  const data = (await json(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(subject)}&page_size=20&mature=false&category=photograph&source=stocksnap,flickr,rawpixel`, signal)) as { results?: { url?: string; title?: string; width?: number; height?: number }[] } | null;
  // Flickr serves the same photo in fixed sizes; pick the one nearest the size the app shows.
  const size = width <= 240 ? "n" : width <= 480 ? "z" : "b";
  const sized = (url: string) => url.replace(/^(https:\/\/live\.staticflickr\.com\/.+)_b\.jpg$/, `$1_${size}.jpg`);
  const found: PhotoCandidate[] = (data?.results ?? []).flatMap((r) => (r.url ? [{ url: sized(r.url), title: r.title ?? "", ...(r.width && r.height ? { width: r.width, height: r.height } : {}) }] : []));
  return usablePhotos(found, STOCK);
}

/** Photos of the subject, best match first; an empty list when no source has one. Never throws. */
export async function findAppPhotos(subject: string, width: number, signal: AbortSignal): Promise<string[]> {
  const key = `${width}:${subject.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < KEEP_MS) return hit.urls;
  // Best-looking source first; the others fill in when it has little or its daily allowance is used up.
  let urls = await openverse(subject, width, signal);
  if (urls.length < 4 && !signal.aborted) urls = [...new Set([...urls, ...(await commons(subject, width, signal))])];
  if (urls.length < 2 && !signal.aborted) urls = [...new Set([...urls, ...(await wikipedia(subject, signal))])];
  if (urls.length) {
    if (cache.size > 800) cache.clear();
    cache.set(key, { urls, at: Date.now() });
  }
  return urls;
}
