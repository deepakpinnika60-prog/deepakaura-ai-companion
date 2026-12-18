/**
 * Sky Cloud safety gate. Every action the model asks for passes through judgeAction before
 * anything touches the computer. Pure rules: the model can only make the gate stricter
 * (by declaring a risk), never looser.
 */
import { isPointerAction, type SkyAction, type SkyMode } from "./skyProtocol";

export type SkyAutonomy = "ask" | "auto";
export type SkySurface = "monitor" | "window" | "browser" | "unknown";
export type SkyDecision = "run" | "confirm" | "simulate" | "refuse";
export type SkyVerdict = { decision: SkyDecision; code: string; reason: string };
export type SkyHistory = { key: string; at: number };

export const SKY_LIMITS = { perMinute: 30, repeat: 3, repeatWindow: 6, approvalMs: 60_000 } as const;

/** Fields that hold secrets: the user types these, never Sky Cloud. */
const SECRET_FIELD = /pass ?(word|code|phrase)|\botp\b|one[- ]?time|\bpin\b|\bmpin\b|\bcvv\b|\bcvc\b|security code|verification code|card (number|no)|\b2fa\b|secret key|recovery (code|phrase)|seed phrase|పాస్\s?వర్డ్|ఓటీపీ|पासवर्ड|ओटीपी/i;
/** Controls whose effect is hard to take back. */
const RISKY_TARGET = /\b(pay|buy|purchase|place (the |my )?order|order now|check ?out|send|submit|post|publish|delete|remove|erase|format|reset|uninstall|install|transfer|withdraw|donate|subscribe|unsubscribe|book now|confirm|sign (in|up|out)|log ?(in|out)|allow|grant|accept|authori[sz]e|empty (trash|recycle bin))\b|పంపు|చెల్లించ|తొలగించ|भेज|भुगतान|हटा/i;
/** Key presses that close, delete or run things. */
const RISKY_KEYS = /%\{F4\}|\{DEL(ETE)?\}|\+\{DEL|\^\+?\{?[wq]\}?$|\^\{?[wq]\}?|#r|\{LWIN\}/i;

/** Indic text often carries invisible joiners; they must not hide a word from the rules. */
const plain = (text: string) => text.normalize("NFC").replace(/[\u200b-\u200d\ufeff]/g, "");

/** Luhn check: a 13-19 digit number that passes is treated as a payment card. */
export function looksLikeCard(text: string): boolean {
  const digits = text.replace(/[\s-]/g, "");
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

export function touchesSecret(a: SkyAction): boolean {
  if (a.risk === "credential") return true;
  if (a.action !== "type") return false;
  return SECRET_FIELD.test(plain(a.target)) || looksLikeCard(a.text ?? "");
}

export function isRisky(a: SkyAction): boolean {
  if (a.risk !== "none") return true;
  if (a.action === "key") return RISKY_KEYS.test(a.keys ?? "");
  if (a.action === "open_url" || a.action === "wait" || a.action === "scroll") return false;
  return RISKY_TARGET.test(plain(a.target));
}

/** Identity of an action for loop detection: same kind, same place (2% cells), same payload. */
export function actionKey(a: SkyAction): string {
  const cell = (v: number | undefined) => (v === undefined ? "-" : Math.round(v * 50));
  return [a.action, cell(a.x), cell(a.y), a.text ?? "", a.keys ?? "", a.url ?? ""].join("|");
}

function invalid(a: SkyAction): string | null {
  if (isPointerAction(a.action) && (a.x === undefined || a.y === undefined)) return "That action needs a position on the screen.";
  if (a.action === "drag" && (a.x2 === undefined || a.y2 === undefined)) return "A drag needs a start and an end.";
  if (a.action === "type" && !a.text) return "There is no text to type.";
  if (a.action === "key" && !a.keys) return "There is no key to press.";
  if (a.action === "open_url" && !/^https?:\/\/[^\s]+$/i.test(a.url ?? "")) return "Only normal web addresses can be opened.";
  return null;
}

export function judgeAction(
  a: SkyAction,
  ctx: { mode: SkyMode; autonomy: SkyAutonomy; surface: SkySurface; companion: boolean; history: SkyHistory[]; now: number },
): SkyVerdict {
  if (ctx.mode === "guide") return { decision: "refuse", code: "guide", reason: "Guide mode is on: explain and point, the user does the step." };
  const bad = invalid(a);
  if (bad) return { decision: "refuse", code: "invalid", reason: bad };
  if (touchesSecret(a)) return { decision: "refuse", code: "credential", reason: "Passwords, codes, PINs and card numbers are typed by the user only. Ask them to enter it and wait." };
  const key = actionKey(a);
  const recent = ctx.history.slice(-SKY_LIMITS.repeatWindow);
  if (a.action !== "wait" && a.action !== "scroll" && recent.filter((h) => h.key === key).length >= SKY_LIMITS.repeat - 1) {
    return { decision: "refuse", code: "repeat", reason: "The same action was already tried and the screen did not change. Try a different way or ask the user." };
  }
  if (ctx.history.filter((h) => ctx.now - h.at < 60_000).length >= SKY_LIMITS.perMinute) {
    return { decision: "refuse", code: "rate", reason: "Too many actions in a minute. Pause and check the screen with the user." };
  }
  if (ctx.mode === "dry") return { decision: "simulate", code: "dry", reason: "Dry run: shown to the user, not executed." };
  if (!ctx.companion) return { decision: "refuse", code: "companion", reason: "The AURA app for Windows is not connected, so nothing can be clicked. Guide the user instead." };
  if (isPointerAction(a.action) && ctx.surface !== "monitor") {
    return { decision: "refuse", code: "surface", reason: "The user is sharing a window or tab, not the whole screen, so positions cannot be trusted. Ask them to share the entire screen for Drive." };
  }
  if (isRisky(a)) return { decision: "confirm", code: "risk", reason: "This step can't easily be undone." };
  if (ctx.autonomy === "ask" && a.action !== "wait" && a.action !== "scroll") return { decision: "confirm", code: "ask", reason: "Ask-first is on." };
  return { decision: "run", code: "ok", reason: "" };
}
