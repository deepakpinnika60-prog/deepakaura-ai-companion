import { FREE_LIMITS, TRIAL, type CeilingKind, type TrialKind, type UsageKind } from "@/lib/usageLimits";
export { FREE_LIMITS, type UsageKind };

export type UsageResult = { ok: boolean; plan: "free" | "pro"; remaining: number; limit?: number; status?: number; error?: string };

const CHECK_FAILED = "Couldn't check your daily allowance. Try again in a moment.";

/** Owner-set daily limit (admin Controls), falling back to the shipped default. */
export async function usageLimit(kind: UsageKind | TrialKind | CeilingKind): Promise<number> {
  const { getAppSettings } = await import("@/lib/appSettings.server");
  return (await getAppSettings())[`limit_${kind}`];
}

export function limitMessage(kind: UsageKind, limit: number): string {
  if (kind === "image") return `You've used your ${limit} free images for today. Upgrade to AURA Ultra (₹400/month) for unlimited images, or come back tomorrow.`;
  if (kind === "chat") return `You've used your ${limit} free AURA Lite messages for today. Upgrade to AURA Ultra (₹400/month) for unlimited chat, or come back tomorrow.`;
  if (kind === "video") return `You've used your ${limit} free videos for today. Upgrade to AURA Ultra (₹400/month) for more videos, or come back tomorrow.`;
  return `You've used your ${limit} free file analyses for today. Upgrade to AURA Ultra (₹400/month) for unlimited files, or come back tomorrow.`;
}

type Counted = { ok: true; plan: "free" | "pro"; remaining: number; limit?: number } | { ok: false; reached: boolean };

/**
 * One atomic daily count (consume_usage locks the row, so parallel requests cannot pass the limit).
 * Fails closed: an unreadable or malformed result is never treated as allowed.
 */
async function count(userId: string, kind: string, limit: number): Promise<Counted> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.rpc("consume_usage" as never, { _user: userId, _kind: kind, _limit: limit } as never);
    if (error) { console.warn("[aura] usage check failed", error.message); return { ok: false, reached: false }; }
    const r = data as unknown as Partial<UsageResult> | null;
    if (!r || typeof r.ok !== "boolean") return { ok: false, reached: false };
    if (!r.ok) return { ok: false, reached: true };
    return { ok: true, plan: r.plan === "pro" ? "pro" : "free", remaining: typeof r.remaining === "number" ? r.remaining : 0, ...(typeof r.limit === "number" ? { limit: r.limit } : {}) };
  } catch (e) {
    console.warn("[aura] usage check failed", e instanceof Error ? e.message : "unknown");
    return { ok: false, reached: false };
  }
}

/** Gives one counted use back when every provider failed. Never throws; paid plans are not counted, so nothing to return. */
export async function releaseUsage(userId: string, kind: UsageKind | CeilingKind): Promise<void> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("release_usage", { _user: userId, _kind: kind });
    if (error) console.warn("[aura] usage release failed", error.message);
  } catch (e) {
    console.warn("[aura] usage release failed", e instanceof Error ? e.message : "unknown");
  }
}

export async function consumeUsage(request: Request, kind: UsageKind): Promise<UsageResult & { userId?: string }> {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return { ok: false, plan: "free", remaining: 0, status: 401, error: "Sign in to use this feature." };
  let userId: string;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: u, error: ue } = await supabaseAdmin.auth.getUser(token);
    if (ue || !u.user) return { ok: false, plan: "free", remaining: 0, status: 401, error: "Sign in to use this feature." };
    userId = u.user.id;
  } catch {
    return { ok: false, plan: "free", remaining: 0, status: 503, error: CHECK_FAILED };
  }
  const limit = await usageLimit(kind);
  const r = await count(userId, kind, limit);
  if (r.ok) return { ...r, userId };
  // Our own outage must not hand out paid provider calls: ask the user to retry instead.
  return r.reached
    ? { ok: false, plan: "free", remaining: 0, limit, status: 429, error: limitMessage(kind, limit) }
    : { ok: false, plan: "free", remaining: 0, status: 503, error: CHECK_FAILED };
}

const CEILING_NAME: Record<CeilingKind, string> = { tts: "read-aloud", stt: "voice typing", assist: "assistant helper" };

/**
 * Daily ceiling for speech and helper calls. `counted` is true only for free users, so a
 * provider failure can give the use back without touching paid accounts.
 */
export async function consumeCeiling(userId: string, kind: CeilingKind): Promise<{ ok: true; counted: boolean } | { ok: false; status: number; error: string }> {
  const limit = await usageLimit(kind);
  const r = await count(userId, kind, limit);
  if (r.ok) return { ok: true, counted: r.plan === "free" };
  if (!r.reached) return { ok: false, status: 503, error: CHECK_FAILED };
  return { ok: false, status: 429, error: `You've reached today's ${CEILING_NAME[kind]} limit. It resets tomorrow, or upgrade to AURA Ultra for unlimited use.` };
}

const TRIAL_NAME: Record<TrialKind, string> = { max: "MAX tasks", meeting: "meeting joins", live: "AURA Live sessions" };

/** Shown when a free user has used every Live session today. */
export function trialLimitMessage(kind: TrialKind, limit: number = TRIAL[kind]): string {
  if (kind === "live") return `You've used today's ${limit} free AURA Live sessions. Come back tomorrow, upgrade to AURA Ultra for unlimited real-time voice, or continue the conversation in chat.`;
  const feature = kind === "max" ? "MAX" : "AURA Meetings";
  return `You've used today's ${limit} free ${TRIAL_NAME[kind]}. Come back tomorrow, or get AURA Ultra (₹400/month) for unlimited ${feature}.`;
}

/** Free daily allowance for MAX / Meetings. Paid users pass without counting. Returns an error message when not allowed. */
export async function consumeTrial(userId: string, kind: TrialKind): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const limit = await usageLimit(kind);
  const r = await count(userId, kind, limit);
  if (r.ok) return { ok: true };
  if (!r.reached) return { ok: false, status: 503, error: "Couldn't check your free uses. Try again in a moment." };
  return { ok: false, status: 429, error: trialLimitMessage(kind, limit) };
}
