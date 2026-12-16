import { predictController } from "./auraController";

/** Language of the latest user message only — earlier turns/memory must not decide it. */
export function replyLanguage(text: string): string {
  const t = text || "";
  const explicit = t.match(/(?:reply|answer|respond|explain|write|translate)\b[^.!?\n]{0,60}?\s+(?:in|into|to)\s+(English|Telugu|Tanglish|Hindi|Tamil|Kannada|Malayalam)\b/i)?.[1]?.toLowerCase();
  if (explicit === "telugu") return "Telugu (Telugu script)";
  if (explicit === "tanglish") return "Telugu/Tanglish (match the user's Tanglish mix)";
  if (explicit) return explicit.charAt(0).toUpperCase() + explicit.slice(1);
  const nativeRequest = t.match(/(ఇంగ్లీష్|ఆంగ్లం|తెలుగు|హిందీ|english|telugu|tanglish)\s*(?:లో|lo)\s*(?:చెప్పు|చెప్పండి|రాయి|ఇవ్వు|cheppu|rayi|ivvu)/i)?.[1]?.toLowerCase();
  if (nativeRequest === "ఇంగ్లీష్" || nativeRequest === "ఆంగ్లం" || nativeRequest === "english") return "English";
  if (nativeRequest === "తెలుగు" || nativeRequest === "telugu") return "Telugu (Telugu script)";
  if (nativeRequest === "హిందీ") return "Hindi";
  if (nativeRequest === "tanglish") return "Telugu/Tanglish (match the user's Tanglish mix)";
  if (/[\u0C00-\u0C7F]/.test(t)) return "Telugu (Telugu script)";
  if (/[\u0900-\u097F]/.test(t)) return "Hindi";
  if (/[\u0B80-\u0BFF]/.test(t)) return "Tamil";
  if (/[\u0C80-\u0CFF]/.test(t)) return "Kannada";
  if (/[\u0D00-\u0D7F]/.test(t)) return "Malayalam";
  if (/[\u0600-\u06FF]/.test(t)) return "Urdu/Arabic (same as the user)";
  const learned = predictController(t).language;
  if (learned.accepted && learned.label === "tanglish") return "Telugu/Tanglish (match the user's Tanglish mix)";
  if (/[a-z]/i.test(t)) return "the same language the user wrote in (English if English)";
  return "the same language the user wrote in";
}

/** A message decides its own reply language unless it is language-neutral: no letters, or one or two Latin words that carry no detectable language. */
function hasLanguageSignal(text: string): boolean {
  if (!replyLanguage(text).startsWith("the same language")) return true;
  return (text.match(/\p{L}+/gu) ?? []).length >= 3;
}

/**
 * Reply language for a turn inside a conversation. The latest message still decides whenever it
 * carries a signal; only a neutral follow-up ("ok", "why?", "2+2?") keeps the language of the
 * user's recent turns instead of drifting to English. One-off translation requests are not a
 * standing language choice, and assistant text or memory never decides.
 */
export function conversationReplyLanguage(latest: string, earlierUserTurns: string[] = []): string {
  const own = replyLanguage(latest);
  if (hasLanguageSignal(latest)) return own;
  for (const previous of earlierUserTurns.slice(-3).reverse()) {
    if (/\btranslat/i.test(previous) || !hasLanguageSignal(previous)) continue;
    const inherited = replyLanguage(previous);
    return inherited.startsWith("the same language") ? own : inherited;
  }
  return own;
}

export function languageLock(text: string): string {
  return `Language preference: ${replyLanguage(text)}. Honor explicit language requests and preserve natural code-mixing. Earlier memory must not override the user's current language.`;
}
