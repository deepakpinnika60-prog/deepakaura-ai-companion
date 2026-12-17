/**
 * AURA App Kit: the design system and runtime (window.kit) that prompt-built apps start from.
 * The kit is added when an app opens, never stored inside the app, so saved apps stay small and
 * every app gets kit fixes. Apps opt in with <html data-aura-kit>; older apps are left untouched.
 */
import kitCss from "./appKit/kit.css.txt?raw";
import kitJs from "./appKit/kit.js.txt?raw";
import { SITE_URL } from "./siteUrl";

export const APP_PHOTO_PATH = "/api/public/app-photo";

/** True when the app was written against the kit. Kit calls without the attribute still count, so a forgotten attribute cannot break the app. */
export function usesAppKit(content: string): boolean {
  return /<html\b[^>]*\bdata-aura-kit\b/i.test(content) || /\bkit\.(?:game|go|toast|dialog|confirm|ask|photo|store|scores|sound|h|icon|count)\b\s*[.(]/.test(content);
}

/** The <style> and <script> that provide the kit. Photos are looked up through `origin`. */
export function appKitTags(origin: string): string {
  const base = /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(origin) ? origin : SITE_URL;
  return `<style data-aura-kit>${kitCss}</style><script data-aura-kit>${kitJs.replace("__AURA_PHOTO_BASE__", base + APP_PHOTO_PATH)}</script>`;
}

/** The app as one self-contained file for download: the kit is written into it so it runs outside AURA. */
export function standaloneApp(content: string): string {
  if (!usesAppKit(content) || /<style data-aura-kit>/.test(content)) return content;
  const tags = appKitTags(SITE_URL);
  return /<head[^>]*>/i.test(content) ? content.replace(/(<head[^>]*>)/i, (head) => head + tags) : tags + content;
}
