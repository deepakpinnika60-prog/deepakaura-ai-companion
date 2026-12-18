import { useCallback, useEffect, useState } from "react";

type PipApi = { requestWindow: (o: { width: number; height: number }) => Promise<Window> };
const api = () => (typeof window === "undefined" ? undefined : (window as unknown as { documentPictureInPicture?: PipApi }).documentPictureInPicture);

/** A small always-on-top window (Chrome and Edge) that carries Sky Cloud's bar over other apps. */
export function useSkyPip() {
  const [pip, setPip] = useState<Window | null>(null);
  const [supported, setSupported] = useState(false);
  useEffect(() => setSupported(!!api()), []);

  /** Must run inside a click. */
  const open = useCallback(async () => {
    const dpip = api();
    if (!dpip) return false;
    try {
      const win = await dpip.requestWindow({ width: 380, height: 330 });
      const doc = win.document;
      // The floating window starts empty: give it the app's styles and fonts.
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          const style = doc.createElement("style");
          style.textContent = Array.from(sheet.cssRules).map((r) => r.cssText).join("\n");
          doc.head.appendChild(style);
        } catch {
          if (!sheet.href) continue;
          const link = doc.createElement("link");
          link.rel = "stylesheet";
          link.href = sheet.href;
          doc.head.appendChild(link);
        }
      }
      doc.title = "Sky Cloud";
      doc.documentElement.className = document.documentElement.className;
      doc.body.className = "sky-workspace sky-pip";
      win.addEventListener("pagehide", () => setPip(null), { once: true });
      setPip(win);
      return true;
    } catch {
      return false;
    }
  }, []);

  const close = useCallback(() => { setPip((w) => { try { w?.close(); } catch { /* already closed */ } return null; }); }, []);
  useEffect(() => () => { try { pip?.close(); } catch { /* already closed */ } }, [pip]);
  return { pip, supported, open, close };
}
