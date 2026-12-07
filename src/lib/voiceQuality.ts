/**
 * Voice-quality signals for the bug detector (pure). Each finished spoken turn is checked for
 * problems a user notices but never reports as an "error": replies in a script the user did not
 * speak, speech heard as another language, AURA answering silence, and slow replies.
 * Only the signal type and scripts leave the device — never the user's words.
 */
export type Script = "telugu" | "devanagari" | "tamil" | "kannada" | "malayalam" | "bengali" | "gujarati" | "gurmukhi" | "odia" | "arabic" | "latin";

const SCRIPTS: [Script, RegExp][] = [
  ["telugu", /[\u0C00-\u0C7F]/],
  ["devanagari", /[\u0900-\u097F]/],
  ["tamil", /[\u0B80-\u0BFF]/],
  ["kannada", /[\u0C80-\u0CFF]/],
  ["malayalam", /[\u0D00-\u0D7F]/],
  ["bengali", /[\u0980-\u09FF]/],
  ["gujarati", /[\u0A80-\u0AFF]/],
  ["gurmukhi", /[\u0A00-\u0A7F]/],
  ["odia", /[\u0B00-\u0B7F]/],
  ["arabic", /[\u0600-\u06FF]/],
  ["latin", /[A-Za-z]/],
];

export function scriptsIn(text: string): Script[] {
  return SCRIPTS.filter(([, re]) => re.test(text)).map(([s]) => s);
}

/** Scripts AURA's voice paths are built for (voiceLanguage.ts: Telugu and Indian English). */
const SUPPORTED: Script[] = ["telugu", "latin"];

export type VoiceSignal = { kind: "script-drift" | "heard-other-language" | "unprompted-reply" | "slow-reply"; detail: string };

/** A user who names a language is asking for it, so a reply in that language is not drift. */
const ASKED_FOR_LANGUAGE = /hindi|tamil|kannada|malayalam|bengali|gujarati|punjabi|odia|urdu|arabic|translate|హిందీ|తమిళ|అనువాద/i;

export function assessVoiceTurn(t: { user: string; assistant: string; latencyMs?: number | undefined; guiding?: boolean; slowMs?: number }): VoiceSignal[] {
  const out: VoiceSignal[] = [];
  const user = t.user.trim();
  const reply = t.assistant.trim();
  const userScripts = scriptsIn(user);
  const replyScripts = scriptsIn(reply);
  const askedFor = ASKED_FOR_LANGUAGE.test(user);

  const foreignHeard = userScripts.filter((s) => !SUPPORTED.includes(s));
  if (foreignHeard.length && !askedFor) out.push({ kind: "heard-other-language", detail: foreignHeard.join("+") });

  const drift = replyScripts.filter((s) => !SUPPORTED.includes(s) && !userScripts.includes(s));
  if (drift.length && !askedFor) out.push({ kind: "script-drift", detail: `${userScripts.join("+") || "none"} → ${drift.join("+")}` });

  if (!user && reply && !t.guiding) out.push({ kind: "unprompted-reply", detail: "reply without user speech" });

  if (user && typeof t.latencyMs === "number" && t.latencyMs > (t.slowMs ?? 3000)) out.push({ kind: "slow-reply", detail: `${Math.round(t.latencyMs / 100) / 10}s` });
  return out;
}

const LABEL: Record<VoiceSignal["kind"], string> = {
  "script-drift": "reply switched to a language the user did not speak",
  "heard-other-language": "user's speech was heard as another language",
  "unprompted-reply": "AURA spoke without the user saying anything",
  "slow-reply": "slow reply after the user stopped speaking",
};

/** Stable issue text: groups by kind and path, keeps scripts as detail. */
export function voiceSignalMessage(path: "Live" | "Voice Chat", s: VoiceSignal): string {
  return `${path} voice: ${LABEL[s.kind]}${s.kind === "slow-reply" ? "" : ` (${s.detail})`}`;
}
