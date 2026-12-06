/** Transport recovery is independent of the user's words and language. */
export const LIVE_RECOVERY = { credentialAttempts: 3, sessionMs: 30 * 60_000, maxReconnects: 12, maxBufferedBytes: 256 * 1024, maxAudioBytes: 512 * 1024 } as const;

export function liveFailureKind(code: number, reason: string): "quota" | "fatal" | "resume" {
  if (/quota|resource[_ ]exhausted|billing|rate.?limit/i.test(reason)) return "quota";
  if (code === 1008 || code === 1003 || /invalid.argument|permission.denied|unauthenticated|not.found/i.test(reason)) return "fatal";
  // 1011 alone is a server error, not proof of exhausted quota.
  return "resume";
}