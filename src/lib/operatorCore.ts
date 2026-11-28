/**
 * AURA Web Operator — shared, browser-safe rules (no I/O).
 * The cloud browser itself lives in cloudBrowser.server.ts.
 */

export type OpElement = { i: number; tag: string; type?: string; t?: string; l?: string; href?: string; v?: string; secret?: number; login?: number; on?: number; filled?: number; combo?: number };
export type OpPage = { url: string; title: string; text: string; els: OpElement[]; boxes?: Record<string, OpBox> };
/** Where an element sits on the screenshot: [left, top, width, height] in % of the visible page. */
export type OpBox = [number, number, number, number];

export type OpAction = {
  action: "search" | "open" | "read" | "click" | "type" | "fill" | "select" | "scroll" | "back" | "tap" | "look" | "note" | "watch" | "schedule" | "handoff" | "done";
  /** look: what AURA's eyes should find on the real screenshot. */
  question?: string;
  thought?: string;
  status?: string;
  query?: string;
  url?: string;
  urls?: string[];
  index?: number;
  text?: string;
  enter?: boolean;
  /** tap: a point on the screenshot in % of the visible page (0-100) — for canvas/SVG/custom widgets missing from ELEMENTS. */
  x?: number;
  y?: number;
  /** fill: several form fields in one step. */
  fields?: { index: number; text: string }[];
  /** Set when the planner's reply couldn't be understood (the server asks again). */
  invalid?: boolean;
  note?: string;
  watch?: { url?: string; what?: string; condition?: string; target?: number | string | null };
  /** schedule: a routine AURA re-runs on its own (daily / chosen weekdays, at an IST hour). */
  schedule?: { goal?: string; hour?: number | string; days?: (number | string)[] };
};

export type OpEvent =
  | { type: "step"; status: string; thought?: string; url?: string; shot?: string; mode?: "browser" | "read"; focus?: OpBox; act?: string; checkpoint?: OpResume }
  | { type: "handoff"; text: string; kind: HandoffKind; url?: string; shot?: string; resume?: OpResume; live?: OpLive }
  | { type: "watch"; id: string; what: string; url: string; condition: string; target?: number | null }
  | { type: "routine"; id: string; goal: string; hour: number; days: number[] }
  | { type: "done"; text: string }
  | { type: "error"; error: string; status?: number };

export type OpResume = { endpoint: string; url: string; history: string[]; notes: string[]; pending?: OpAction; asked?: string; liveId?: string };
/** approve = final pay/submit click; secret = password/OTP/card the user must type; help = login, captcha or missing info. */
export type HandoffKind = "approve" | "secret" | "help";
/** Take-over link: the user drives the same cloud browser; AURA takes no screenshots meanwhile. */
export type OpLive = { url: string; expiresAt: number };

const ACTIONS = new Set(["search", "open", "read", "click", "type", "fill", "select", "scroll", "back", "tap", "look", "note", "watch", "schedule", "handoff", "done"]);

/** Parses the planner's reply into a safe action; unknown output becomes "done" so the loop always ends. */
export function parseAction(raw: string): OpAction {
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) return { action: "done", text: raw.trim().slice(0, 600), invalid: true };
  try {
    const o = JSON.parse(m[0]) as OpAction;
    if (!o || !ACTIONS.has(o.action)) return { action: "done", text: String((o as { text?: string })?.text ?? ""), invalid: true };
    if (o.index !== undefined) o.index = Number(o.index);
    if (o.action === "tap") {
      const x = Number(o.x), y = Number(o.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return { action: "done", text: "", invalid: true };
      o.x = Math.min(100, Math.max(0, x)); o.y = Math.min(100, Math.max(0, y));
    }
    if (o.action === "fill") {
      // Models name these keys differently ("i", "value"); accept the common variants.
      type Loose = { index?: unknown; i?: unknown; text?: unknown; value?: unknown };
      // Also seen: {"fields":{"fields":[...]}} and {"fields":{"8":"student"}}.
      let raw: unknown = o.fields;
      if (raw && !Array.isArray(raw) && typeof raw === "object") {
        const inner = (raw as { fields?: unknown }).fields;
        raw = Array.isArray(inner) ? inner : Object.entries(raw as Record<string, unknown>).map(([index, text]) => ({ index, text }));
      }
      o.fields = (Array.isArray(raw) ? (raw as Loose[]) : [])
        .map((f) => ({ index: Number(f?.index ?? f?.i), text: String(f?.text ?? f?.value ?? "") }))
        .filter((f) => Number.isFinite(f.index))
        .slice(0, 15);
      if (!o.fields.length) return { action: "done", text: "", invalid: true };
    }
    return o;
  } catch {
    return { action: "done", text: "", invalid: true };
  }
}

/** Buttons that spend money, submit for real or destroy data — AURA must stop and ask first. */
const IRREVERSIBLE = /\b(pay|payment|place\s*order|buy\s*now|checkout|confirm\s*(and|&)?\s*pay|proceed\s*to\s*pay|book\s*now|confirm\s*booking|submit|apply\s*now|final\s*submit|send\s*money|transfer|donate|subscribe|purchase|delete|remove\s*account|deactivate|place\s*bid)\b|చెల్లించు|పే\s*చేయి/i;
/** Fields AURA never types into. */
const SECRET_FIELD = /(password|passcode|otp|one[\s-]*time|pin\b|upi\s*pin|cvv|cvc|card\s*(no|number)|security\s*code|aadhaar|aadhar|pan\s*(no|number|card)|account\s*number|ifsc)/i;

export function elementLabel(el?: OpElement): string {
  if (!el) return "";
  const seen = new Set<string>();
  const parts = [el.t, el.l, el.type].filter((x): x is string => !!x?.trim()).filter((x) => {
    const k = x.trim().toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return parts.join(" ").trim();
}

/** True when clicking this element would commit money, a booking, an application or a deletion. */
export function needsApproval(el?: OpElement): boolean {
  if (!el) return false;
  const label = [el.t, el.l].filter(Boolean).join(" ");
  const money = /\b(pay|payment|order|buy|checkout|purchase|transfer|send\s*money|donate|book|delete|deactivate|bid)\b|చెల్లించు/i.test(label);
  // Signing in, sending/verifying an OTP commits nothing — AURA may press those itself.
  if (!money && (el.login || /\b(log\s*in|sign\s*in|login|signin|verify|send\s*otp|get\s*otp|resend)\b/i.test(label))) return false;
  if (IRREVERSIBLE.test(label)) return true;
  // Unlabelled or unknown submit buttons are treated as final; search/next steps are not.
  return el.type === "submit" && !/\b(search|find|go|filter|next|continue|load\s*more|show|vethuku)\b|వెతుకు/i.test(el.t ?? "");
}

/** True for password / OTP / card / ID fields — the user must type these themselves. */
export function isSecretField(el?: OpElement): boolean {
  if (!el) return false;
  if (el.type === "password" || el.secret) return true;
  return SECRET_FIELD.test(elementLabel(el));
}

/** Reads a price/number like "₹1,29,999", "Rs. 899.50", "$12" → 129999 / 899.5 / 12. */
export function parsePrice(s: string | number | null | undefined): number | null {
  if (typeof s === "number") return Number.isFinite(s) ? s : null;
  if (!s) return null;
  const m = String(s).replace(/,/g, "").match(/-?\d+(\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

export type WatchCondition = "below" | "above" | "change" | "available";
export function normalizeCondition(c?: string): WatchCondition {
  const s = (c ?? "").toLowerCase();
  if (/below|under|less|drop|cheaper|<|taggi/.test(s)) return "below";
  if (/above|over|more|exceed|rise|>|perig/.test(s)) return "above";
  if (/avail|stock|open|seat|ticket|slot|book/.test(s)) return "available";
  return "change";
}

/** Decides whether a watch should alert the user now. */
export function watchTriggered(
  cond: WatchCondition,
  target: number | null,
  prev: { value: string | null; number: number | null },
  now: { value: string; number: number | null; available?: boolean },
): boolean {
  if (cond === "below") return now.number !== null && target !== null && now.number <= target && (prev.number === null || prev.number > target);
  if (cond === "above") return now.number !== null && target !== null && now.number >= target && (prev.number === null || prev.number < target);
  if (cond === "available") return now.available === true && prev.value !== "available";
  // "change": first reading only records a baseline
  return prev.value !== null && now.value.trim() !== "" && now.value.trim() !== prev.value.trim();
}

// ---------- Routines: tasks AURA re-runs by itself on a schedule (India time) ----------
const IST_MS = 330 * 60_000;
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Clamps a planner/user schedule to a valid IST hour and weekday list (empty = every day). */
export function normalizeSchedule(s?: { hour?: number | string; days?: (number | string)[] }): { hour: number; days: number[] } {
  const h = Math.round(Number(s?.hour));
  const hour = Number.isFinite(h) && h >= 0 && h <= 23 ? h : 8;
  const days = [...new Set((s?.days ?? []).map((d) => Math.round(Number(d))).filter((d) => d >= 0 && d <= 6))].sort();
  return { hour, days: days.length === 7 ? [] : days };
}

/** Next time (after `from`) a routine is due: `hour`:00 India time on one of `days` (0 = Sunday; empty = daily). */
export function nextRunAt(hour: number, days: number[], from: Date = new Date()): Date {
  const local = new Date(from.getTime() + IST_MS);
  for (let d = 0; d <= 8; d++) {
    const at = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + d, hour) - IST_MS;
    const weekday = new Date(at + IST_MS).getUTCDay();
    if (at > from.getTime() + 60_000 && (!days.length || days.includes(weekday))) return new Date(at);
  }
  return new Date(from.getTime() + 86_400_000);
}

/** "Every day · 8 AM", "Weekdays · 7 PM", "Mon, Thu · 9 AM". */
export function describeSchedule(hour: number, days: number[]): string {
  const h = hour % 12 || 12;
  const time = `${h} ${hour < 12 ? "AM" : "PM"}`;
  const set = [...days].sort().join(",");
  const when = !days.length ? "Every day" : set === "1,2,3,4,5" ? "Weekdays" : set === "0,6" ? "Weekends" : days.length === 1 ? `Every ${DAY_NAMES[days[0]]}` : [...days].sort().map((d) => DAY_NAMES[d]).join(", ");
  return `${when} · ${time}`;
}

/** "Every morning tell me…", "daily check…", "roju 8 ki…" — a recurring web task. */
const RECURRING = /\b(every\s+(day|morning|evening|night|week|weekday|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|daily|each\s+(day|morning|evening)|roju|prathi\s*roju|prati\s*roju|weekly)\b|రోజూ|ప్రతి\s*రోజు/i;
const TASKISH = /\b(check|tell|send|find|track|news|price|rate|update|summar|brief|headlines|weather|report|look\s*up|search|cheppu|chudu|vethuku)/i;
export function wantsRoutine(text: string): boolean {
  return RECURRING.test(text) && TASKISH.test(text);
}

/** Phrases that mean "do this on the web for me". */
const WEB_TASK =
  /\b(compare\s+(the\s+)?prices?|cheapest|lowest\s+price|best\s+(deal|price)|price\s+(track|alert|watch|drop)|track\s+(the\s+)?price|notify\s+me\s+when|alert\s+me\s+when|watch\s+(this|the)\s+(price|page|ticket)|monitor\s+(this|the)|fill\s+(the\s+|this\s+|a\s+)?(form|application)|apply\s+(for|on)|book\s+(a\s+)?(ticket|table|slot|appointment|flight|train|bus|hotel)|check\s+availability|across\s+(sites|websites)|on\s+(amazon|flipkart|myntra|croma|reliance\s*digital|makemytrip|irctc|redbus|zomato|swiggy)|go\s+to\s+\S+\.(com|in|org|net)|open\s+\S+\.(com|in|org|net)\s+and)\b|ధర\s*(పోల్చు|తగ్గి)|ఫారం\s*నింపు|form\s*(fill|nimpu)\s*chey|price\s*compare\s*chey|track\s*chey/i;

export const OPERATOR_PREFIX = /^\s*(\/web|\/operator|operator\s*[:,-]|web\s*operator\s*[:,-])\s*/i;

/** Plain "go do it on a website" requests in any phrasing (English / Telugu / Tenglish). */
const WEB_GENERIC =
  /\b(log\s*in\s+to|sign\s*in\s+to|on\s+(the\s+)?(\S+\s+)?(website|site|portal)|(website|site|portal)\s+(lo|meeda)|search\s+on\s+\S+\.(com|in|org|net|gov\.in)|(visit|check|use)\s+\S+\.(com|in|org|net|gov\.in)|order\s+(a\s+|some\s+)?\S+\s+(on|from)\s+\S+|register\s+(on|for)|(book|order|apply|register)\s+chey)\b|వెబ్‌?సైట్\s*లో|సైట్\s*లో/i;

/** True when a chat message should go to the Web Operator. The operator is an AURA Ultra feature only. */
export function wantsOperator(text: string, model: string): boolean {
  if (model !== "AURA Ultra") return false;
  return OPERATOR_PREFIX.test(text) || WEB_TASK.test(text) || WEB_GENERIC.test(text) || wantsRoutine(text);
}

/** True when someone asks for the operator (/web) on a model that doesn't include it. */
export function operatorLocked(text: string, model: string): boolean {
  return model !== "AURA Ultra" && OPERATOR_PREFIX.test(text);
}

export function stripOperatorPrefix(text: string): string {
  return text.replace(OPERATOR_PREFIX, "").trim();
}

/** Wraps a bare widget JSON line in an aura-ui fence so the chat renders it as a card. */
export function fenceWidgets(text: string): string {
  // Models sometimes fence cards as ```json — re-label those so they render as cards.
  let t = text.trim().replace(/```json\s*\n(\s*\{\s*"type"\s*:\s*"(matrix|kpi|brief|checklist)")/g, "```aura-ui\n$1");
  // Drop placeholder links like [notes](#).
  t = t.replace(/\[([^\]]+)\]\(#\)/g, "$1");
  if (!t || /```aura-ui/.test(t)) return t;
  return t.replace(/^(\{"type"\s*:\s*"(matrix|kpi|brief|checklist)"[\s\S]*?\})\s*$/m, "```aura-ui\n$1\n```");
}

/**
 * Shrinks page text for the planner: long runs of short menu lines (category lists, footers)
 * collapse into one line, so the real content (products, prices, ratings) fits in the window.
 */
export function compactText(text: string, max = 3500): string {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const out: string[] = [];
  let run: string[] = [];
  // The last short line before a number is usually that number's label (a product name) — keep it.
  const flush = (keepLast: boolean) => {
    const tail = keepLast && run.length > 8 ? run.pop() : undefined;
    if (run.length > 8) out.push(`[menu: ${run.slice(0, 4).join(" · ")} … +${run.length - 4} more]`);
    else out.push(...run);
    if (tail) out.push(tail);
    run = [];
  };
  for (const l of lines) {
    if (l.length <= 28 && !/\d/.test(l)) run.push(l);
    else { flush(true); out.push(l); }
  }
  flush(false);
  return out.join("\n").slice(0, max);
}

/** Words/numbers a star-rating CSS class or label carries ("star-rating Five", "rating-45", "4.5 out of 5"). */
export function ratingHint(cls: string, label = ""): string {
  const lab = label.match(/(\d(?:\.\d)?)\s*(?:out of|\/)\s*5/i);
  if (lab) return `${lab[1]}/5`;
  if (!/star|rating/i.test(cls)) return "";
  const w = cls.match(/\b(one|two|three|four|five)\b/i);
  if (w) return `${["one", "two", "three", "four", "five"].indexOf(w[1].toLowerCase()) + 1}/5`;
  const n = cls.match(/(?:star|rating)s?[-_]?(\d)(?:[-_]?(\d))?\b/i);
  if (n) return `${n[1]}${n[2] && n[2] !== "0" ? `.${n[2]}` : ""}/5`;
  return "";
}

/**
 * After a fill, checks which requested fields really hold their value (custom widgets often
 * ignore scripted input). Returns labels of fields that did NOT take — the planner must fix
 * them and the final answer must not claim them.
 */
export function unfilledFields(want: { index: number; text: string }[], page: Pick<OpPage, "els" | "text">): string[] {
  const norm = (x: string) => x.toLowerCase().replace(/[\s\-()+]/g, "");
  const missed: string[] = [];
  for (const f of want) {
    const el = page.els.find((x) => x.i === f.index);
    if (!el || el.secret) continue;
    const t = f.text.trim();
    if (!t) continue;
    if (el.type === "checkbox" || el.type === "radio") { if (el.on === 0 && !/^(no|false|0|off|uncheck)$/i.test(t)) missed.push(elementLabel(el) || `#${el.i}`); continue; }
    if (el.tag === "select") { if (!el.v) missed.push(elementLabel(el) || `#${el.i}`); continue; }
    const ok = el.combo ? norm(page.text).includes(norm(t)) || norm(el.v ?? "").includes(norm(t)) : norm(el.v ?? "").includes(norm(t).slice(0, 30));
    if (!ok) missed.push(elementLabel(el) || `#${el.i}`);
  }
  return missed;
}

/** Non-secret form fields on the last page, so the final answer reports what is really filled. */
export function formState(els: OpElement[]): string {
  return els
    .filter((e) => !e.secret && (e.tag === "input" || e.tag === "textarea" || e.tag === "select") && e.type !== "submit" && e.type !== "button" && e.type !== "file")
    .slice(0, 30)
    .map((e) => `${elementLabel(e) || `#${e.i}`}: ${e.type === "checkbox" || e.type === "radio" ? (e.on ? "checked" : "not checked") : e.v ? `"${e.v}"` : "EMPTY"}`)
    .join("; ");
}

/** Cheap "did anything change?" signature of a page: url + visible text size/sample + element count. */
export function pageFingerprint(p: Pick<OpPage, "url" | "text" | "els"> | null | undefined): string {
  if (!p) return "";
  const t = p.text ?? "";
  return `${p.url}|${t.length >> 4}|${t.slice(0, 300)}|${t.slice(-200)}|${p.els?.length ?? 0}`;
}

/** Backtracking: the last distinct page before the current one (skips the current page and search pseudo-pages). */
export function backtrackTarget(trail: string[], current: string): string | null {
  for (let k = trail.length - 1; k >= 0; k--) {
    const u = trail[k];
    if (u && u !== current && /^https?:/.test(u)) return u;
  }
  return null;
}

/** Centre of an element's on-screen box, in % of the page — the pixel fallback when a DOM click does nothing. */
export function boxCentre(b: OpBox | undefined): { x: number; y: number } | null {
  if (!b) return null;
  const x = b[0] + b[2] / 2, y = b[1] + b[3] / 2;
  return x >= 0 && x <= 100 && y >= 0 && y <= 100 ? { x, y } : null;
}

/** Compact element list for the vision model: index, label and on-screen box, so it can answer "click #N" or "tap x,y". */
export function visionElements(p: Pick<OpPage, "els" | "boxes"> | null | undefined, max = 60): string {
  if (!p) return "";
  return p.els.slice(0, max).map((e) => {
    const b = p.boxes?.[String(e.i)];
    return `#${e.i} ${e.tag}${e.type ? `/${e.type}` : ""} "${elementLabel(e).slice(0, 50)}"${b ? ` @[${b.map(Math.round).join(",")}]` : ""}`;
  }).join("\n");
}
