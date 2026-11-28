// Pure helpers for how fast the Meetings page checks on AURA's meeting bot.

/** Bot states where AURA hasn't settled into the call yet. */
export const JOINING_STATES = ["queued", "joining_call", "in_waiting_room", "in_waiting_for_host"];

/** Check every 2s while the bot is getting in or during the first minute, every 5s after that. */
export function pollDelay(status?: string, elapsedMs = 60_000): number {
  return elapsedMs < 60_000 || !status || JOINING_STATES.includes(status) ? 2000 : 5000;
}

/** A bot meeting still in progress: its cloud row is written by the server, so the page must not overwrite it. */
export function isLiveBotMeeting(m: { botId?: string; notes?: unknown }): boolean {
  return Boolean(m.botId) && !m.notes;
}

const AURA_NAME = "(?:aura|ఆరా)";
const OPENERS = "(?:@|hey\\s+|hi\\s+|hello\\s+|ok(?:ay)?\\s+|yo\\s+|dear\\s+)?";
const LEADING = new RegExp(`^\\s*${OPENERS}${AURA_NAME}(?![\\p{L}\\p{N}])[\\s,:;.!?-]*([\\s\\S]*)$`, "iu");
const MENTION = new RegExp(`@${AURA_NAME}(?![\\p{L}\\p{N}])[\\s,:;.!?-]*([\\s\\S]*)$`, "iu");
const TRAILING = new RegExp(`^([\\s\\S]*?)[\\s,]+${AURA_NAME}\\s*[?!.]*\\s*$`, "iu");

/**
 * Works out whether a Meet chat line is talking to AURA, and returns the request.
 * "hey aura what's next", "AURA, summarise", "@aura notes", "what did we decide, aura?" all count;
 * a passing mention like "the aura of the room" does not, and AURA's own replies never do.
 */
export function auraRequest(text: string, sender = ""): string | null {
  const t = text.trim();
  if (!t || /^AURA:/i.test(t) || /^aura( notetaker)?$/i.test(sender.trim())) return null;
  const m = LEADING.exec(t) ?? MENTION.exec(t) ?? TRAILING.exec(t);
  if (!m) return null;
  return (m[1] ?? "").trim() || "Summarise the meeting so far.";
}

const BOT_LINE = /^(\[[^\]]+\]\s*)?aura(\s+notetaker)?\s*:/i;
const BOT_GREETING = /i'?m aura\b.*taking notes/i;

/** Transcript without AURA's own lines (its greeting and chat replies). */
export function humanLines(transcript: string): string[] {
  return transcript.split("\n").map((l) => l.trim()).filter((l) => l && !BOT_LINE.test(l) && !BOT_GREETING.test(l));
}

/** True only when people actually talked — silence, noise or AURA's greeting alone must not become notes. */
export function hasRealDiscussion(transcript: string, minWords = 25): boolean {
  const words = humanLines(transcript)
    .map((l) => l.replace(/^(\[[^\]]+\]\s*)?[^:]{1,40}:\s/, ""))
    .join(" ")
    .match(/[\p{L}\p{N}]{2,}/gu) ?? [];
  return words.length >= minWords;
}

export const EMPTY_NOTES_SUMMARY = "No discussion was recorded in this meeting.";
