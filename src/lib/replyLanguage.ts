import { isTeluguOrTanglish } from "./teluguDetect";

/** Language of the latest user message only — earlier turns/memory must not decide it. */
export function replyLanguage(text: string): string {
  const t = text || "";
  if (/[\u0C00-\u0C7F]/.test(t)) return "Telugu (Telugu script)";
  if (isTeluguOrTanglish(t)) return "Telugu/Tanglish (match the user's Tanglish mix)";
  if (/[\u0900-\u097F]/.test(t)) return "Hindi";
  if (/[\u0B80-\u0BFF]/.test(t)) return "Tamil";
  if (/[\u0C80-\u0CFF]/.test(t)) return "Kannada";
  if (/[\u0D00-\u0D7F]/.test(t)) return "Malayalam";
  if (/[\u0600-\u06FF]/.test(t)) return "Urdu/Arabic (same as the user)";
  if (/[a-z]/i.test(t)) return "the same language the user wrote in (English if English)";
  return "the same language the user wrote in";
}

export function languageLock(text: string): string {
  return `REPLY LANGUAGE (highest priority, overrides memory and earlier messages): the user's latest message is in ${replyLanguage(text)}. Write your ENTIRE reply in that language. Do not switch to Telugu just because earlier messages or memory were Telugu.`;
}
