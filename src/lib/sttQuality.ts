/**
 * Speech-to-text confidence gates (pure, client/server safe).
 *
 * Whisper-style models invent words for silence and room noise. Rather than filtering known
 * phrases, keep only segments the model itself scores as real speech, using the thresholds
 * OpenAI's Whisper reference decoder uses (no_speech 0.6, avg logprob -1.0, compression 2.4).
 */
export type WhisperSegment = { text?: unknown; no_speech_prob?: unknown; avg_logprob?: unknown; compression_ratio?: unknown };

const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

export function isSpokenSegment(s: WhisperSegment): boolean {
  const noSpeech = num(s.no_speech_prob, 0);
  const logprob = num(s.avg_logprob, 0);
  if (noSpeech > 0.6 && logprob < -1) return false; // the model says nobody was speaking
  if (num(s.compression_ratio, 1) > 2.4) return false; // repetition loop, a classic hallucination
  return logprob >= -1.5; // too unsure to trust as the user's words
}

/** Text the user actually said, or "" when the audio was silence/noise. */
export function spokenWhisperText(body: unknown): string {
  const d = (body ?? {}) as { text?: unknown; segments?: unknown };
  if (!Array.isArray(d.segments)) return typeof d.text === "string" ? d.text.trim() : "";
  return (d.segments as WhisperSegment[])
    .filter(isSpokenSegment)
    .map((s) => (typeof s.text === "string" ? s.text : ""))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

/** Deepgram alternative is trusted only when its own confidence says it is speech. */
export function spokenDeepgramText(body: unknown, minConfidence = 0.5): string {
  const alt = (body as { results?: { channels?: { alternatives?: { transcript?: unknown; confidence?: unknown }[] }[] } } | null)
    ?.results?.channels?.[0]?.alternatives?.[0];
  if (!alt || typeof alt.transcript !== "string") return "";
  return num(alt.confidence, 0) >= minConfidence ? alt.transcript.trim() : "";
}
