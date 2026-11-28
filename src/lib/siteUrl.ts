/** AURA's public address. Links people share should always point here, never at a hosting preview URL. */
export const SITE_URL = "https://auramax.space";

export function shareUrl(path: string) {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
