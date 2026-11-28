import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const ADMIN_EMAILS = ["justdeepak000@gmail.com"];

function assertAdmin(claims: unknown) {
  const email = String((claims as { email?: string })?.email ?? "").toLowerCase();
  if (!ADMIN_EMAILS.includes(email)) throw new Error("Forbidden");
}

const KEYS: Array<[string, string]> = [
  ["Gemini", "GEMINI_API_KEY"],
  ["Groq", "GROQ_API_KEY"],
  ["NVIDIA", "NVIDIA_API_KEY"],
  ["Mistral", "MISTRAL_API_KEY"],
  ["GitHub Models", "GITHUB_TOKEN"],
  ["OpenRouter", "OPENROUTER_API_KEY"],
  ["Cloudflare AI", "CLOUDFLARE_API_TOKEN"],
  ["Hugging Face", "HF_TOKEN"],
  ["OpenAI", "OPENAI_API_KEY"],
];

export const getAdminOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { probe?: boolean }) => d ?? {})
  .handler(async ({ context, data }) => {
    assertAdmin(context.claims);
    const keys = KEYS.map(([label, env]) => ({ label, env, present: !!process.env[env] }));

    let fleet: Array<{ id: string; label: string; textModel?: string; models: number }> = [];
    let probes: Array<{ id: string; ok?: boolean; latencyMs?: number }> | null = null;
    try {
      const { availableProviders } = await import("@/lib/omniroute/providers.server");
      fleet = availableProviders().map((p) => ({ id: p.id, label: p.label, textModel: p.textModel, models: p.models.length }));
      if (data.probe) {
        const { checkProviders } = await import("@/lib/omniroute/router.server");
        probes = JSON.parse(JSON.stringify(await checkProviders())) as Array<{ id: string; ok?: boolean; latencyMs?: number }>;
      }
    } catch (e) {
      console.error("[admin] fleet", e);
    }

    const base = (process.env.AURA_BRAIN_URL || "").replace(/\/+$/, "");
    let brain = { url: base ? "configured" : "not set", online: false, latencyMs: null as number | null };
    if (base) {
      const t0 = Date.now();
      try {
        const r = await fetch(`${base}/health`, { signal: AbortSignal.timeout(5000) });
        brain = { url: "configured", online: r.ok, latencyMs: Date.now() - t0 };
      } catch {
        /* offline */
      }
    }
    return { keys, fleet, probes, brain, checkedAt: new Date().toISOString() };
  });

export const listAdminPayments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    assertAdmin(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("aura_payment_requests")
      .select("id,email,plan,amount,utr_number,status,created_at")
      .eq("status", "pending").order("created_at", { ascending: false }).limit(100);
    return data ?? [];
  });

export const reviewAdminPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; approve: boolean }) => d)
  .handler(async ({ context, data }) => {
    assertAdmin(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: r } = await supabaseAdmin.from("aura_payment_requests").select("*").eq("id", data.id).eq("status", "pending").maybeSingle();
    if (!r) throw new Error("Not pending");
    await supabaseAdmin.from("aura_payment_requests").update({ status: data.approve ? "approved" : "rejected", reviewed_at: new Date().toISOString() }).eq("id", data.id);
    if (data.approve) {
      const { data: sub } = await supabaseAdmin.from("aura_subscriptions").select("current_period_end").eq("user_id", r.user_id).eq("plan", r.plan).maybeSingle();
      const base = Math.max(Date.now(), sub ? new Date(sub.current_period_end).getTime() : 0);
      await supabaseAdmin.from("aura_subscriptions").upsert({ user_id: r.user_id, plan: r.plan, status: "active", current_period_end: new Date(base + 30 * 864e5).toISOString() }, { onConflict: "user_id,plan" });
    }
    return { ok: true };
  });

export const registerTelegramWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    assertAdmin(context.claims);
    const { telegramApi, telegramWebhookSecret } = await import("./telegram.server");
    const secret = await telegramWebhookSecret();
    if (!secret) return { ok: false, description: "Telegram not configured" };
    const res = await telegramApi("setWebhook", {
      url: "https://deepakaura.lovable.app/api/public/telegram/webhook",
      secret_token: secret,
      allowed_updates: ["callback_query", "message"],
    });
    return { ok: !!res?.ok, description: String(res?.description ?? "") };
  });

export const listAdminErrors = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    assertAdmin(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("aura_error_logs")
      .select("id,message,stack,route,user_email,source,created_at")
      .eq("resolved", false).order("created_at", { ascending: false }).limit(100);
    return { rows: data ?? [], telegram: !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) };
  });

export const resolveAdminErrors = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id?: string }) => d ?? {})
  .handler(async ({ context, data }) => {
    assertAdmin(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const q = supabaseAdmin.from("aura_error_logs").update({ resolved: true });
    await (data.id ? q.eq("id", data.id) : q.eq("resolved", false));
    return { ok: true };
  });

export const testTelegramAlert = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    assertAdmin(context.claims);
    const { sendTelegram } = await import("@/lib/telegram.server");
    return { ok: await sendTelegram("✅ AURA test alert — error alerts are working!") };
  });

export const getAdminBusiness = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    assertAdmin(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    const [{ data: usersRes }, { data: usage }, { data: subs }, { data: pays }] = await Promise.all([
      supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 }),
      supabaseAdmin.from("usage_daily").select("user_id,kind,count").eq("day", today),
      supabaseAdmin.from("aura_subscriptions").select("user_id,plan,status,current_period_end"),
      supabaseAdmin.from("aura_payment_requests").select("amount,created_at").eq("status", "approved"),
    ]);
    const users = usersRes?.users ?? [];
    const email = new Map(users.map((u) => [u.id, u.email ?? "—"]));
    const per = new Map<string, { image: number; file: number }>();
    for (const r of usage ?? []) {
      const p = per.get(r.user_id) ?? { image: 0, file: 0 };
      if (r.kind === "image" || r.kind === "file") p[r.kind] += r.count;
      per.set(r.user_id, p);
    }
    const now = Date.now();
    const active = (subs ?? []).filter((s) => s.status === "active" && new Date(s.current_period_end).getTime() > now);
    const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
    const all = pays ?? [];
    return {
      totalUsers: users.length,
      newToday: users.filter((u) => u.created_at?.slice(0, 10) === today).length,
      activeToday: per.size,
      usage: [...per.entries()].map(([id, v]) => ({ email: email.get(id) ?? id.slice(0, 8), ...v })).sort((a, b) => b.image + b.file - a.image - a.file).slice(0, 50),
      subscribers: active.map((s) => ({ email: email.get(s.user_id) ?? s.user_id.slice(0, 8), plan: s.plan, until: s.current_period_end })),
      ultra: active.filter((s) => s.plan === "ultra").length,
      flash: active.filter((s) => s.plan === "flash").length,
      revenueMonth: all.filter((p) => new Date(p.created_at) >= month).reduce((a, p) => a + Number(p.amount), 0),
      revenueTotal: all.reduce((a, p) => a + Number(p.amount), 0),
    };
  });

const DB_TABLES = [
  "profiles", "user_roles", "user_plans", "aura_subscriptions", "aura_payment_requests", "usage_daily",
  "conversations", "messages", "memories", "user_files", "knowledge_chunks", "mcp_connections",
  "aura_google_accounts", "aura_scheduled_tasks", "aura_error_logs", "operator_watches", "operator_routines",
  "published_sites", "studio_site_settings", "studio_site_views", "studio_app_records", "studio_app_roles", "studio_app_users",
] as const;
type DbTable = (typeof DB_TABLES)[number];
// Never send secrets/tokens to the browser, even to the admin.
const HIDDEN = /secret|token|password|key_|_key|refresh|access/i;

export const getAdminDatabase = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { table?: string }) => d ?? {})
  .handler(async ({ context, data }) => {
    assertAdmin(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const counts = await Promise.all(DB_TABLES.map(async (t) => {
      const { count } = await supabaseAdmin.from(t).select("*", { count: "exact", head: true });
      return { table: t as string, count: count ?? 0 };
    }));
    const { data: usersRes } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const { data: subs } = await supabaseAdmin.from("aura_subscriptions").select("user_id,plan,status,current_period_end");
    const now = Date.now();
    const users = (usersRes?.users ?? []).map((u) => ({
      id: u.id, email: u.email ?? "—", created: u.created_at, lastSignIn: u.last_sign_in_at ?? null,
      provider: String(u.app_metadata?.provider ?? "email"),
      plans: (subs ?? []).filter((s) => s.user_id === u.id && s.status === "active" && new Date(s.current_period_end).getTime() > now).map((s) => s.plan),
    })).sort((a, b) => (b.created ?? "").localeCompare(a.created ?? ""));
    let rows: Record<string, unknown>[] = [];
    if (data.table && (DB_TABLES as readonly string[]).includes(data.table)) {
      const { data: r } = await supabaseAdmin.from(data.table as DbTable).select("*").limit(100);
      rows = ((r ?? []) as unknown as Record<string, unknown>[]).map((row) => {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(row)) {
          if (k === "embedding") continue;
          out[k] = HIDDEN.test(k) ? "••••" : typeof v === "string" && v.length > 200 ? v.slice(0, 200) + "…" : v;
        }
        return out;
      });
    }
    return { counts, users, rows: JSON.parse(JSON.stringify(rows)) as Record<string, string | number | boolean | null>[] };
  });

export const getAdminMax = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    assertAdmin(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("max_tasks").select("id,user_id,goal,status,error,steps_done,updated_at").order("updated_at", { ascending: false }).limit(60);
    const { data: u } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const em = new Map((u?.users ?? []).map((x) => [x.id, x.email ?? "—"]));
    return (data ?? []).map((t) => ({ ...t, email: em.get(t.user_id) ?? t.user_id.slice(0, 8) }));
  });

export const setUserUltra = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; grant: boolean }) => d)
  .handler(async ({ context, data }) => {
    assertAdmin(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.grant) {
      await supabaseAdmin.from("aura_subscriptions").upsert({ user_id: data.userId, plan: "ultra", status: "active", current_period_end: new Date(Date.now() + 30 * 864e5).toISOString() }, { onConflict: "user_id,plan" });
    } else {
      await supabaseAdmin.from("aura_subscriptions").update({ status: "cancelled" }).eq("user_id", data.userId).eq("plan", "ultra");
    }
    return { ok: true };
  });
