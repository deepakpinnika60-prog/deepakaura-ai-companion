/** Who may use the parts of Sky Cloud that spend the owner's model keys: AURA Ultra subscribers and admins. */
import type { RequestUser } from "@/lib/requestAuth.server";

export type SkyAccess = { ok: true; admin: boolean } | { ok: false; status: number; error: string };

/** Read through the caller's own session, the same way the live session's entitlements are. */
export async function skyAccess(user: RequestUser, what = "Planning, web search and code in Sky Cloud"): Promise<SkyAccess> {
  const [role, subscription, plan] = await Promise.all([
    user.sb.rpc("has_role", { _user_id: user.userId, _role: "admin" }),
    user.sb.from("aura_subscriptions").select("id").eq("user_id", user.userId).eq("status", "active").in("plan", ["ultra", "flash"]).gt("current_period_end", new Date().toISOString()).limit(1).maybeSingle(),
    user.sb.from("user_plans").select("plan,expires_at").eq("user_id", user.userId).maybeSingle(),
  ]);
  if (role.error || subscription.error || plan.error) return { ok: false, status: 503, error: "Your access could not be checked just now. Try again in a moment." };
  const admin = role.data === true;
  const paid = admin || !!subscription.data || (!!plan.data && plan.data.plan !== "free" && (!plan.data.expires_at || Date.parse(plan.data.expires_at) > Date.now()));
  if (!paid) return { ok: false, status: 403, error: `${what} need AURA Ultra.` };
  if (!admin) {
    const { getAppSettings } = await import("@/lib/appSettings.server");
    if (!(await getAppSettings()).skycloud_enabled) return { ok: false, status: 503, error: "Sky Cloud is paused by the owner right now." };
  }
  return { ok: true, admin };
}
