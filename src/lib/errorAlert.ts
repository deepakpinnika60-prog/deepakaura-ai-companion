// Client-side: every error a user hits (crashes, failed requests, error popups,
// console errors) is sent to /api/public/error-report → owner's Telegram bot.
import { toast } from "sonner";

const sent = new Map<string, number>();
let installed = false;
let nativeFetch: typeof fetch | undefined;
const IGNORE = /ResizeObserver|Script error|AbortError|aborted|Load failed|error-report|Download the React DevTools/i;

function userEmail(): string | undefined {
  try {
    const k = Object.keys(localStorage).find((x) => x.endsWith("-auth-token"));
    return k ? JSON.parse(localStorage.getItem(k) || "{}")?.user?.email : undefined;
  } catch {
    return undefined;
  }
}

function toText(v: unknown): string {
  if (v instanceof Error) return v.message;
  if (typeof v === "string") return v;
  try { return JSON.stringify(v); } catch { return String(v); }
}

export function sendErrorAlert(error: unknown, source = "client") {
  if (typeof window === "undefined") return;
  const e = error as { message?: string; stack?: string } | undefined;
  const message = String(e?.message ?? toText(error) ?? "Unknown error").slice(0, 500);
  if (!message || IGNORE.test(message)) return;
  const now = Date.now();
  // Same message once per minute per tab; hard cap protects against loops.
  if ((sent.get(message) ?? 0) > now - 60_000 || sent.size > 200) return;
  sent.set(message, now);
  (nativeFetch ?? fetch)("/api/public/error-report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    keepalive: true,
    body: JSON.stringify({ message, stack: String(e?.stack ?? "").slice(0, 3000), route: location.pathname, email: userEmail(), source }),
  }).catch(() => {});
}

export function installErrorAlerts() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (ev) => sendErrorAlert(ev.error ?? ev.message, "window"));
  window.addEventListener("unhandledrejection", (ev) => sendErrorAlert(ev.reason, "promise"));

  // Every red error popup shown to a user.
  const origToastError = toast.error;
  toast.error = ((msg: unknown, data?: { description?: unknown }) => {
    const desc = data?.description ? ` — ${toText(data.description)}` : "";
    sendErrorAlert(`Popup: ${toText(msg)}${desc}`, "popup");
    return origToastError(msg as never, data as never);
  }) as typeof toast.error;

  // Every failed request to AURA's own server (and network failures).
  nativeFetch = window.fetch.bind(window);
  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const own = url.startsWith("/") || url.startsWith(location.origin);
    const path = own ? url.replace(location.origin, "").split("?")[0] : "";
    try {
      const res = await nativeFetch!(input, init);
      if (own && res.status >= 400 && !path.includes("error-report")) {
        sendErrorAlert(`Request failed ${res.status}: ${init?.method ?? "GET"} ${path}`, "request");
      }
      return res;
    } catch (err) {
      if (own && !path.includes("error-report")) sendErrorAlert(`Network error: ${path} — ${toText(err)}`, "network");
      throw err;
    }
  }) as typeof fetch;

  // Errors logged by app code.
  const origConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    origConsoleError(...args);
    const first = args.find((a) => a instanceof Error) ?? args.map(toText).join(" ");
    sendErrorAlert(first, "console");
  };
}
