/**
 * "Stop" said aloud. When everything the user said is a stop word, the app stops the task itself, at
 * once, without waiting for the model to hear it and decide. Only a whole utterance counts: "stop the
 * music" is a request for the model, not a stop.
 */
const WORDS = [
  "stop", "stop it", "stop now", "stop that", "cancel", "cancel that", "cancel it", "abort", "halt", "never mind", "nevermind", "freeze", "wait", "hold on", "enough", "leave it",
  // Telugu, as spoken and as written
  "aagu", "aagandi", "aagipo", "aagi po", "aapu", "aapandi", "aapey", "aapeyi", "aapei", "aapesey", "aapeseyi", "chalu", "chaalu", "vaddu", "oddu",
  "ఆగు", "ఆగండి", "ఆగిపో", "ఆపు", "ఆపండి", "ఆపేయ్", "ఆపేయి", "ఆపేసేయ్", "చాలు", "వద్దు",
  // Hindi
  "ruko", "ruk", "ruk jao", "ruk ja", "bas", "bas karo", "band karo", "rehne do", "रुको", "रुक", "रुक जाओ", "रुक जा", "बस", "बस करो", "बंद करो", "रहने दो",
];
const norm = (t: string) => t.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const STOPS = new Set(WORDS.map(norm));
const POLITE = "hey|ok|okay|please|sky cloud|sky|aura|arey|are|ra|andi|ji|yaar|bhai";
const LEAD = new RegExp(`^(?:(?:${POLITE}) )+`), TRAIL = new RegExp(`(?: (?:${POLITE}))+$`);

/** True when the whole of what was said is a stop word, with or without a polite word around it, or the same one repeated. */
export function isStop(text: string): boolean {
  const s = norm(text).replace(LEAD, "").replace(TRAIL, "").trim();
  if (!s || s.length > 40) return false;
  if (STOPS.has(s)) return true;
  const parts = s.split(" ");
  return parts.length >= 2 && parts.length <= 3 && new Set(parts).size === 1 && STOPS.has(parts[0] ?? "");
}
