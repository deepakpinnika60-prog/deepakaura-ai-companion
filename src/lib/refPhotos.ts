// "Reference photos" (Settings → General): up to 3 photos of the user, kept on
// this device, sent with image requests that ask for a picture of "me".

export const MAX_REF_PHOTOS = 3;
const KEY = "aura.refPhotos";

export function loadRefPhotos(): string[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string" && x.startsWith("data:image/")).slice(0, MAX_REF_PHOTOS) : [];
  } catch {
    return [];
  }
}

export function saveRefPhotos(list: string[]): string[] {
  const next = list.slice(0, MAX_REF_PHOTOS);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full */
  }
  return next;
}

/** Does this image request ask for a picture of the user themself? */
export function wantsSelf(text: string): boolean {
  return /\b(me|myself|my\s+(face|photo|picture|selfie|avatar|look))\b/i.test(text) || /(నన్ను|నా\s*ఫోటో|నేను)/.test(text);
}
