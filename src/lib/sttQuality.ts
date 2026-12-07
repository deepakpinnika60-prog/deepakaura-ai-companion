/**
 * Speech-to-text confidence gates (pure, client/server safe).
 *
 * Whisper-style models invent words for silence and room noise. Rather than filtering known
 * phrases, drop only what the model itself marks as non-speech, using the rules OpenAI's Whisper
 * reference decoder uses: a segment is silence when no_speech_prob > 0.6 AND avg_logprob < -1.0,
 * and compression_ratio > 2.4 is a repetition loop.
 *
 * Low avg_logprob alone is NOT a reason to drop words: Telugu and other lower-resource languages
 * routinely score -1.0 to -2.0 on real, correct speech. Dropping those segments deleted parts of
 * Telugu sentences, so the text no longer matched what the user said.
 */
export type WhisperSegment = { text?: unknown; no_speech_prob?: unknown; avg_logprob?: unknown; compression_ratio?: unknown };

const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

export function isSpokenSegment(s: WhisperSegment): boolean {
  if (num(s.no_speech_prob, 0) > 0.6 && num(s.avg_logprob, 0) < -1) return false; // nobody was speaking
  return num(s.compression_ratio, 1) <= 2.4; // repetition loop, a classic hallucination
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
