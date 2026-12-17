import { APP_SANDBOX, appDocument, type AppState } from "./auraApps";
import { appTestInspector, type AppTestSuiteType, type AppScenarioType } from "./appEvaluation";

export type AppRuntimeResult = { errors: string[]; width: number; contentWidth: number };
/** Startup/layout smoke check only. This does not claim to test every workflow. */
export async function checkAppRuntime(content: string, signal: AbortSignal, state: AppState = {}, tests: AppTestSuiteType = []): Promise<AppRuntimeResult> {
  const errors: string[] = [];
  let result: AppRuntimeResult = { errors: [], width: 360, contentWidth: 0 };
  for (const width of [360, 1280]) {
    const startup = await checkFrame(content, signal, state, width, []);
    result = startup;
    errors.push(...startup.errors.map(e => `${width}px startup: ${e}`));
    if (startup.errors.length) continue;
    for (const test of tests) {
      const cloud = new Map<string, unknown>();
      const run = await checkFrame(content, signal, {}, width, test.steps, cloud, test.offline);
      errors.push(...run.errors.map(e => `${width}px / ${test.name}: ${e}`));
      if (!run.errors.length && test.reload.length) {
        const reload = await checkFrame(content, signal, run.state, width, test.reload, cloud, test.offline);
        errors.push(...reload.errors.map(e => `${width}px / ${test.name} after reload: ${e}`));
      }
    }
  }
  return { errors: [...new Set(errors)], width: result.width, contentWidth: result.contentWidth };
}

function checkFrame(content: string, signal: AbortSignal, state: AppState, width: number, steps: AppScenarioType["steps"], cloud = new Map<string, unknown>(), offline = false): Promise<AppRuntimeResult & { state: AppState }> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    const channel = `check-${crypto.randomUUID()}`;
    const errors: string[] = [];
    let snapshot = { ...state };
    frame.setAttribute("sandbox", APP_SANDBOX);
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    // On screen but invisible: browsers stop animation frames in a frame placed outside the viewport, so a game would never advance while it is checked.
    frame.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:900px;border:0;opacity:0;pointer-events:none;z-index:-1;`;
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
      if (data.type === "state" && data.state && typeof data.state === "object") snapshot = { ...data.state };
      // In-memory simulation only: no provider quota, account tokens or real cloud writes.
      if (data.type === "ai" || data.type === "data") {
        let result: unknown = null;
        if (data.type === "data" && !offline) {
          const key = String(data.key ?? "");
          if (data.action === "get") result = cloud.get(key) ?? null;
          if (data.action === "set") { cloud.set(key, data.value); result = true; }
          if (data.action === "delete") { cloud.delete(key); result = true; }
          if (data.action === "list") {
            const keys = [...cloud.keys()].sort().filter(k => !data.after || k > data.after);
            const page = keys.slice(0, 2);
            result = { records: page.map(key => ({ key, value: cloud.get(key), updated_at: new Date().toISOString() })), next: keys.length > page.length ? page.at(-1) ?? null : null };
          }
        }
        frame.contentWindow?.postMessage({ auraApp: channel, type: data.type === "ai" ? "aiResult" : "dataResult", id: data.id,
          ...(data.type === "ai" || offline ? { error: "Service unavailable during isolated checks." } : { result }),
        }, "*");
      }
      if (data.type !== "smoke") return;
      if (Array.isArray(data.failures)) errors.push(...data.failures.filter((s: unknown): s is string => typeof s === "string").slice(0, 5));
      const contentWidth = Number(data.contentWidth);
      if (!data.visible) errors.push("The app rendered no visible content.");
      if (contentWidth > width + 2) errors.push(`The app overflows a ${width}px screen.`);
      cleanup();
      resolve({ errors: [...new Set(errors)], width, contentWidth, state: snapshot });
    };
    const timeout = setTimeout(() => { cleanup(); resolve({ errors: [...errors, "App checks did not complete."], width, contentWidth: 0, state: snapshot }); }, Math.min(40000, 5000 + steps.length * 1700));
    signal.addEventListener("abort", abort, { once: true });
    window.addEventListener("message", receive);
    const inspector = appTestInspector(channel, steps);
    const doc = appDocument(content, state, channel, true);
    frame.srcdoc = /<\/body>/i.test(doc) ? doc.replace(/<\/body>/i, `${inspector}</body>`) : doc + inspector;
    document.body.append(frame);
  });
}