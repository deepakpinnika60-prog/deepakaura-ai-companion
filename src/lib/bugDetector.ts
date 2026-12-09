/**
 * Bug detector core (pure, client/server safe): turns any raw error, failed request, voice-quality
 * signal or health-check failure into one grouped issue with a category and severity.
 *
 * Grouping uses a normalised fingerprint, so "Request failed 500: /api/max/3f2a…" and the same
 * failure for another task become one issue with a count instead of a flood of separate alerts.
 */
import { explainError, isNoise } from "./errorExplain";
import type { Severity } from "./appSettings";

export type BugCategory = "crash" | "request" | "voice" | "provider" | "health" | "data" | "client";

export type Classified = {
  /** Expected behaviour (sign-in needed, daily limit, user input) — logged, never an issue. */
  expected: boolean;
  fingerprint: string;
  title: string;
  category: BugCategory;
  severity: Severity;
};

/** Replace values that change between occurrences of the same bug. */
export function normalizeMessage(message: string): string {
  return message
    .replace(/https?:\/\/[^\s"')]+/g, "<url>")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "<email>")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "<id>")
    .replace(/\b[0-9a-f]{16,}\b/gi, "<hex>")
    .replace(/(["'`])(?:(?!\1).){1,120}\1/g, "<text>")
    .replace(/\b\d+(\.\d+)?\b/g, (n) => (/^[45]\d\d$/.test(n) ? n : "<n>"))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

/** Short, stable hash (FNV-1a) — same input, same fingerprint, in browser and Worker alike. */
export function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function routeKey(route?: string): string {
  return ((route ?? "").split("?")[0] ?? "").replace(/\/[0-9a-f-]{8,}(?=\/|$)/gi, "/<id>").slice(0, 80);
}

function categoryFor(source: string, message: string): BugCategory {
  if (source === "health") return "health";
  if (source === "voice-quality") return "voice";
  if (source === "provider") return "provider";
  if (source === "page-crash" || source === "window" || source === "promise") return "crash";
  if (source === "request" || source === "network") return "request";
  if (source === "server") return /quota|credential|provider|rejected/i.test(message) ? "provider" : "request";
  return "client";
}

const LEVEL: Record<"urgent" | "check" | "info", Severity> = { urgent: "high", check: "medium", info: "low" };

export function classifyError(d: { message: string; source?: string; route?: string; severity?: Severity }): Classified {
  const message = d.message || "Unknown error";
  const source = d.source ?? "client";
  const category = categoryFor(source, message);
  const explained = explainError(message);
  // Network drops and old-tab chunk errors are the user's connection or a publish, not a bug.
  const protectedSignal = ["health", "voice", "provider", "crash"].includes(category) || /hydrat/i.test(message) || !!d.severity;
  const benign = /Network error|Failed to fetch dynamically imported module/i.test(message) && !protectedSignal;
  const expected = !protectedSignal && (isNoise(message) || explained.level === "info" || benign);
  let severity: Severity = d.severity ?? LEVEL[explained.level];
  if (!d.severity) {
    if (category === "crash") severity = "high";
    if (source === "page-crash") severity = "critical";
    if (category === "voice") severity = "medium";
    if (category === "provider" && /\b(401|403|429)\b|quota|credential/i.test(message)) severity = "high";
  }
  const norm = normalizeMessage(message);
  const fingerprint = `${category}:${hash(`${category}|${routeKey(d.route)}|${norm}`)}`;
  const title = category === "health" || category === "voice" || category === "provider" ? message.slice(0, 200) : `${explained.title} — ${norm.slice(0, 140)}`;
  return { expected, fingerprint, title, category, severity };
}
