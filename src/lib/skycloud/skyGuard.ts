/**
 * Sky Cloud safety gate. Every action the model asks for passes through judgeAction before
 * anything touches the computer. Pure rules: the model can only make the gate stricter
 * (by declaring a risk), never looser.
 */
import { isPointerAction, linkKind, type SkyAction, type SkyRisk } from "./skyProtocol";

export type SkySurface = "monitor" | "window" | "browser" | "unknown";
/** run = do it now. review = show it at the spot and wait for the user to click or press a key. refuse = never. */
export type SkyDecision = "run" | "review" | "refuse";
export type SkyVerdict = { decision: SkyDecision; code: string; reason: string };
export type SkyHistory = { key: string; at: number };

export const SKY_LIMITS = { perMinute: 60, repeat: 3, repeatWindow: 6, reviewMs: 60_000 } as const;

/** Fields that hold secrets: the user types these, never Sky Cloud. A postal "PIN code" is an address, not a secret. */
const SECRET_FIELD = /pass ?(word|code|phrase)|\botp\b|one[- ]?time|\bpin\b(?! ?code)|\bmpin\b|\bcvv\b|\bcvc\b|security code|verification code|card (number|no)|\b2fa\b|secret key|recovery (code|phrase)|seed phrase|పాస్\s?వర్డ్|ఓటీపీ|पासवर्ड|ओटीपी/i;
/**
 * Controls whose effect cannot be taken back: money, things deleted for good, software installed,
 * access handed out. Sending a message the user asked for is not here (the owner chose that), nor are
 * ordinary buttons (Sign in, Confirm, Accept, Close): stopping for those made every small task wait on the user.
 */
const RISKY_TARGET = /\b(pay(ment)?|buy|purchase|place (the |my )?order|order now|check ?out|delete|erase|format|factory reset|uninstall|install|transfer|withdraw|donate|subscribe|book now|grant|authori[sz]e|empty (the )?(trash|recycle bin))\b|చెల్లించ|తొలగించ|भुगतान|हटा/i;
/** Key presses that delete for good or open the Run box. Closing a window or a tab is an ordinary step. */
const RISKY_KEYS = /\+\{DEL(ETE)?\}|#r|\{LWIN\}/i;
/** What the model may flag for review. A plain form or search it calls "submit" is an ordinary step. */
const REVIEW_RISKS: SkyRisk[] = ["delete", "pay", "install", "account"];

/** Programs that run commands or change the system: opening one waits for the user's review. */
const POWER_APP = /^(cmd|command|powershell|pwsh|wt|windowsterminal|terminal|regedit|reg|mshta|wscript|cscript|msiexec|rundll32|regsvr32|sc|schtasks|taskkill|diskpart|format|shutdown|bcdedit|net|netsh|gpedit|mmc|control)(\.exe|\.msc|\.cpl)?$/i;
/** Files that run when opened. */
const RUNNABLE = /\.(exe|msi|msix|appx|bat|cmd|com|scr|pif|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|hta|lnk|reg|jar|cpl|msc|dll|url)$/i;
const APP_NAME = /^[\p{L}\p{N} ._+&'()-]{1,80}$/u;
const SETTINGS_PAGE = /^ms-settings:[a-z0-9-]*$/i;
const LOCAL_PATH = /^[a-z]:[\\/][^<>"|?*\n]{0,240}$/i;

/** What open_app may start: a program by name, a Windows settings page, or something on a local drive. */
export function appKind(app: string | undefined): "name" | "settings" | "path" | null {
  const a = (app ?? "").trim();
  if (!a) return null;
  if (SETTINGS_PAGE.test(a)) return "settings";
  if (LOCAL_PATH.test(a) && !a.includes("..")) return "path";
  return APP_NAME.test(a) ? "name" : null;
}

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
  if (REVIEW_RISKS.includes(a.risk)) return true;
  if (a.action === "key") return RISKY_KEYS.test(a.keys ?? "");
  // Keys pressed straight after typed text are judged like any other key press.
  if (a.action === "type" && a.keys && RISKY_KEYS.test(a.keys)) return true;
  if (a.action === "open_app") {
    const app = (a.app ?? "").trim(), kind = appKind(app);
    if (kind === "path") return RUNNABLE.test(app);
    return kind === "name" && POWER_APP.test(app);
  }
  if (a.action === "open_url" || a.action === "wait" || a.action === "scroll" || a.action === "look" || a.action === "read") return false;
  return RISKY_TARGET.test(plain(a.target));
}

/** Identity of an action for loop detection: same kind, same place (2% cells), same payload. */
export function actionKey(a: SkyAction): string {
  const cell = (v: number | undefined) => (v === undefined ? "-" : Math.round(v * 50));
  return [a.action, cell(a.x), cell(a.y), a.text ?? "", a.keys ?? "", a.url ?? "", a.app ?? ""].join("|");
}

function invalid(a: SkyAction): string | null {
  if (isPointerAction(a.action) && (a.x === undefined || a.y === undefined)) return "That action needs a position on the screen.";
  if (a.action === "drag" && (a.x2 === undefined || a.y2 === undefined)) return "A drag needs a start and an end.";
  if (a.action === "type" && !a.text) return "There is no text to type.";
  if (a.action === "key" && !a.keys) return "There is no key to press.";
  if (a.action === "open_url" && !linkKind(a.url)) return "Only web addresses and links that open an app (mail, phone, chat, settings) can be opened.";
  if (a.action === "open_app" && !appKind(a.app)) return "Only a program name, a Windows settings page or a folder on this computer can be opened.";
  return null;
}

export function judgeAction(
  a: SkyAction,
  ctx: { canAct: boolean; surface: SkySurface; companion: boolean; history: SkyHistory[]; now: number },
): SkyVerdict {
  if (!ctx.canAct) return { decision: "refuse", code: "plan", reason: "This account can guide but not act. Explain and point; the user does the step." };
  const bad = invalid(a);
  if (bad) return { decision: "refuse", code: "invalid", reason: bad };
  if (touchesSecret(a)) return { decision: "refuse", code: "credential", reason: "Passwords, codes, PINs and card numbers are typed by the user only. Ask them to enter it and wait." };
  const key = actionKey(a);
  const recent = ctx.history.slice(-SKY_LIMITS.repeatWindow);
  if (a.action !== "wait" && a.action !== "scroll" && a.action !== "look" && a.action !== "read" && recent.filter((h) => h.key === key).length >= SKY_LIMITS.repeat - 1) {
    return { decision: "refuse", code: "repeat", reason: "The same action was already tried and the screen did not change. Try a different way or ask the user." };
  }
  if (ctx.history.filter((h) => ctx.now - h.at < 60_000).length >= SKY_LIMITS.perMinute) {
    return { decision: "refuse", code: "rate", reason: "Too many actions in a minute. Pause and check the screen with the user." };
  }
  if (!ctx.companion) return { decision: "refuse", code: "companion", reason: "Acting is not available right now: Sky Cloud cannot reach this computer's controls. Tell the user that in one short sentence (restarting the AURA desktop app usually fixes it), then guide them." };
  if (isPointerAction(a.action) && ctx.surface !== "monitor") {
    return { decision: "refuse", code: "surface", reason: "The screen Sky Cloud sees does not match the main screen, so positions cannot be trusted. Guide the user instead." };
  }
  if (isRisky(a)) return { decision: "review", code: "risk", reason: "This step can't easily be undone." };
  return { decision: "run", code: "ok", reason: "" };
}
