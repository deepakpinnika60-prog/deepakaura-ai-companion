/** Pure helpers for the pictures prompt-built apps show (kit.photo / <img data-photo>). */

export type PhotoRequest = { subject: string; width: number; index: number };

const WIDTHS = [240, 480, 960, 1600] as const;
/** Subjects that must never be looked up: the photo sources are public and unmoderated. */
const UNSAFE = /\b(nude|nudity|naked|porn\w*|sex\w*|erotic\w*|nsfw|fetish|genital\w*|penis|vagina|boobs?|topless|gore|corpse|beheading|suicide|swastika)\b/i;

export function isUnsafeSubject(text: string): boolean {
  return UNSAFE.test(text);
}

/** Reads ?q=&w=&n= into a bounded request; null when there is no usable subject. */
export function parsePhotoRequest(params: URLSearchParams): PhotoRequest | null {
  const subject = (params.get("q") ?? "").replace(/[^\p{L}\p{M}\p{N}\s'&.,-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!subject) return null;
  const wanted = Number(params.get("w")) || 480;
  const width = WIDTHS.find((w) => w >= wanted) ?? 1600;
  const n = Math.floor(Number(params.get("n")) || 0);
  return { subject, width, index: Math.min(49, Math.max(0, n)) };
}

function hash(text: string): number {
  let n = 2166136261;
  for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619);
  return n >>> 0;
}

/** A calm gradient picture, the same for the same subject, shown when no real photo is found. Never contains text. */
export function placeholderSvg(subject: string): string {
  const n = hash(subject || "aura");
  const a = n % 360;
  const b = (a + 40 + ((n >> 9) % 80)) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${a},70%,52%)"/><stop offset="1" stop-color="hsl(${b},75%,32%)"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><circle cx="${90 + (n % 220)}" cy="${80 + ((n >> 5) % 240)}" r="${90 + ((n >> 3) % 90)}" fill="#fff" opacity=".09"/><circle cx="${300 - ((n >> 7) % 200)}" cy="${330 - ((n >> 11) % 160)}" r="${60 + ((n >> 13) % 80)}" fill="#000" opacity=".1"/></svg>`;
}

export type PhotoCandidate = { url: string; title: string; mime?: string; width?: number; height?: number };

const JUNK = /(logo|icon|flag[_ ]of|symbol|signature|map[_ ]of|locator|coat[_ ]of[_ ]arms|diagram|chart|screenshot|scan|page[_ ]\d|\.svg|\.pdf|\.djvu|\.tiff?)/i;

/** Keeps real, reasonably shaped photographs from an allowed picture host; drops logos, maps, scans and unsafe titles. */
export function usablePhotos(found: PhotoCandidate[], hosts: RegExp): string[] {
  const out: string[] = [];
  for (const item of found) {
    if (!item.url.startsWith("https://")) continue;
    let host = "";
    try { host = new URL(item.url).hostname; } catch { continue; }
    if (!hosts.test(host)) continue;
    if (item.mime && !/^image\/(jpeg|webp)$/.test(item.mime)) continue;
    if (JUNK.test(item.title) || JUNK.test(item.url) || isUnsafeSubject(item.title.replace(/_/g, " "))) continue;
    if (item.width && item.height) {
      const ratio = item.width / item.height;
      if (item.width < 400 || ratio < 0.45 || ratio > 2.6) continue;
    }
    if (!out.includes(item.url)) out.push(item.url);
  }
  return out;
}
