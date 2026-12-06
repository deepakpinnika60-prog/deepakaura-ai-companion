import { appDocument, type AppState } from "./auraApps";

export type AppRuntimeResult = { errors: string[]; width: number; contentWidth: number };
/** Startup/layout smoke check only. This does not claim to test every workflow. */
export function checkAppRuntime(content: string, signal: AbortSignal, state: AppState = {}): Promise<AppRuntimeResult> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    const channel = `check-${crypto.randomUUID()}`;
    const errors: string[] = [];
    frame.setAttribute("sandbox", "allow-scripts");
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    frame.style.cssText = "position:fixed;left:-10000px;top:0;width:360px;height:740px;border:0;";
    const cleanup = () => {
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
      window.removeEventListener("message", receive);
      frame.remove();
    };
    const abort = () => { cleanup(); reject(signal.reason ?? new DOMException("Stopped", "AbortError")); };
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow || event.origin !== "null" || event.data?.auraApp !== channel) return;
      const data = event.data;
      if (data.type === "error" && typeof data.message === "string") errors.push(data.message.slice(0, 300));
      // Smoke tests never spend quota or write cloud records. Apps must handle bridge failures.
      if (data.type === "ai" || data.type === "data") frame.contentWindow?.postMessage({
        auraApp: channel, type: data.type === "ai" ? "aiResult" : "dataResult", id: data.id,
        ...(data.type === "data" ? { result: data.action === "list" ? { records: [], next: null } : data.action === "get" ? null : true } : { error: "AI is unavailable during startup checks." }),
      }, "*");
      if (data.type !== "smoke") return;
      if (Array.isArray(data.failures)) errors.push(...data.failures.filter((s: unknown): s is string => typeof s === "string").slice(0, 5));
      const width = Number(data.width), contentWidth = Number(data.contentWidth);
      if (!data.visible) errors.push("The app rendered no visible content.");
      if (contentWidth > width + 2) errors.push("The app overflows a 360px phone screen.");
      cleanup();
      resolve({ errors: [...new Set(errors)], width, contentWidth });
    };
    const timeout = setTimeout(() => { cleanup(); resolve({ errors: [...errors, "App startup did not complete."], width: 360, contentWidth: 0 }); }, 5000);
    signal.addEventListener("abort", abort, { once: true });
    window.addEventListener("message", receive);
    const inspector = `<script>setTimeout(()=>{const elements=Array.from(document.body?.querySelectorAll('*')??[]).filter(e=>!['SCRIPT','STYLE','LINK'].includes(e.tagName)&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0);const visible=elements.length>0;const failures=elements.filter(e=>e.children.length===0).map(e=>(e.textContent??'').trim()).filter(t=>t.length<300&&/^(?:error loading|failed to (?:load|initialize|start)|could not (?:load|initialize|start)|uncaught\\b)/i.test(t));parent.postMessage({auraApp:${JSON.stringify(channel)},type:'smoke',visible,failures,width:innerWidth,contentWidth:document.documentElement.scrollWidth},'*')},800)</script>`;
    const doc = appDocument(content, state, channel, true);
    frame.srcdoc = /<\/body>/i.test(doc) ? doc.replace(/<\/body>/i, `${inspector}</body>`) : doc + inspector;
    document.body.append(frame);
  });
}