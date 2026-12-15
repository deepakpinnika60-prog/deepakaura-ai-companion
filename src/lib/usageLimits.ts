/** Daily free-plan limits (Asia/Kolkata day). Paid users (user_plans) are unlimited. Shared by server checks and the Usage screen. */
export const FREE_LIMITS = { image: 5, file: 5, chat: 50, video: 2 } as const;
export type UsageKind = keyof typeof FREE_LIMITS;

/** Today's date in India (YYYY-MM-DD) — the day free limits reset on. */
export function istDay(now = Date.now()): string {
  return new Date(now + 5.5 * 3600_000).toISOString().slice(0, 10);
}

/** Free daily allowance for MAX and Meetings (India day, every day, no end date). Ultra is unlimited. */
/** live = new AURA Live sessions (reconnects of the same session are not counted). */
export const TRIAL = { max: 3, meeting: 5, live: 5 } as const;
export type TrialKind = keyof typeof TRIAL;

/** Daily abuse ceilings for free users on speech and background helper calls (owner-adjustable in Controls). */
export const CEILINGS = { tts: 300, stt: 300, assist: 600 } as const;
export type CeilingKind = keyof typeof CEILINGS;
