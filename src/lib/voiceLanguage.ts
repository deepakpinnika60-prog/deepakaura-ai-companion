/**
 * One language and speaking policy for every voice path: AURA Live, the audio-only Voice Chat
 * fallback and voice typing. Each path used to carry its own language list and its own rules,
 * and they drifted apart (Live decoded Telugu/English while its prompt invited Hindi, the backup
 * speech engine had no language hint at all). Change languages here, nowhere else.
 */
export const VOICE_LANGUAGES = [
  { code: "en-IN", base: "en", name: "Indian English" },
  { code: "te-IN", base: "te", name: "Telugu" },
] as const;

/** BCP-47 hints for providers that take full locale codes (Gemini Live transcription). */
export const VOICE_LANGUAGE_CODES: string[] = VOICE_LANGUAGES.map((l) => l.code);

/** Decoder context for Whisper-style engines, which take one free-text prompt instead of a list. */
export const VOICE_DECODER_CONTEXT = `Conversational speech in ${VOICE_LANGUAGES.map((l) => l.name).join(" or ")}, including Tenglish (Telugu mixed with English).`;

/** Deepgram multilingual hints (`language_hint` repeated once per language). */
export function deepgramLanguageHints(): string {
  return VOICE_LANGUAGES.map((l) => `language_hint=${l.base}`).join("&");
}

/** How AURA chooses its reply language in any spoken conversation. */
export const VOICE_LANGUAGE_RULE =
  "LANGUAGE: the user speaks Telugu, Tenglish (Telugu mixed with English) or English. Reply in the language their whole utterance is built on and mirror their mixing: Telugu gets natural spoken Telugu, Tenglish gets natural Tenglish, English gets English. Keep that language for the rest of the conversation until the user changes it. Never switch to Hindi or any other language because a word sounds similar, is shared between Indian languages, or the audio is unclear; use another language only when the user clearly asks for it by name. If the meaning is unclear, ask briefly in the user's current language instead of guessing.";

/** Silence is silence: no invented words for breathing, fans, TV or other people. */
export const VOICE_SILENCE_RULE =
  "SILENCE AND NOISE: answer only words the user actually spoke to you. Silence, breathing, background noise, TV or other people talking get no reply: say nothing and keep listening, never greet or fill silence on your own. When the user is clearly talking to you but you could not make out the words, do not invent them and do not stay silent: briefly ask them to say it again, in the language they are using.";

/** Spoken replies: same shape whichever voice path answers. */
export const VOICE_STYLE_RULE =
  "Your reply is spoken aloud: plain natural speech, no markdown, lists, emojis, code or URLs. Let the question decide the length: a direct question gets a short direct answer, an explanation gets just enough detail. When interrupted, stop and listen; do not repeat yourself unless asked.";

/**
 * Locale for speaking a reply aloud, read from the reply's own script: Telugu script must be
 * spoken by a Telugu voice, never read out by an English one. Romanised Tenglish stays en-IN.
 */
export function speechLocaleFor(text: string): "te-IN" | "en-IN" {
  return /[\u0C00-\u0C7F]/.test(text) ? "te-IN" : "en-IN";
}

/** True when an English-only voice can say this text (no letters outside the Latin script). */
export function englishVoiceCanSay(text: string): boolean {
  return !/[^\p{Script=Latin}\P{L}]/u.test(text);
}
