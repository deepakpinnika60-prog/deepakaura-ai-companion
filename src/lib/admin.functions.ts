import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const requireAuraAdmin = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ context, next }) => {
    const { assertAuraAdmin } = await import("./auraAdmin.server");
    await assertAuraAdmin(context);
    return next();
  });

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
  .middleware([requireAuraAdmin])
  .inputValidator((d: { probe?: boolean }) => d ?? {})
  .handler(async ({ context, data }) => {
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

    const brain = { url: "Hosted providers only", online: false, latencyMs: null as number | null };
    return { keys, fleet, probes, brain, checkedAt: new Date().toISOString() };
  });

export const listAdminPayments = createServerFn({ method: "POST" })
  .middleware([requireAuraAdmin])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("aura_payment_requests")
      .select("id,email,plan,amount,utr_number,status,created_at")
      .eq("status", "pending").order("created_at", { ascending: false }).limit(100);
    return data ?? [];
  });

export const reviewAdminPayment = createServerFn({ method: "POST" })
  .middleware([requireAuraAdmin])
  .inputValidator((d: { id: string; approve: boolean }) => d)
  .handler(async ({ context, data }) => {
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
  .middleware([requireAuraAdmin])
  .handler(async ({ context }) => {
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
  .middleware([requireAuraAdmin])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("aura_error_logs")
      .select("id,message,stack,route,user_email,source,created_at")
      .eq("resolved", false).order("created_at", { ascending: false }).limit(100);
    return { rows: data ?? [], telegram: !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) };
  });

export const resolveAdminErrors = createServerFn({ method: "POST" })
  .middleware([requireAuraAdmin])
  .inputValidator((d: { id?: string }) => d ?? {})
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const q = supabaseAdmin.from("aura_error_logs").update({ resolved: true });
    await (data.id ? q.eq("id", data.id) : q.eq("resolved", false));
    return { ok: true };
  });

export const testTelegramAlert = createServerFn({ method: "POST" })
  .middleware([requireAuraAdmin])
  .handler(async ({ context }) => {
    const { sendTelegram } = await import("@/lib/telegram.server");
    return { ok: await sendTelegram("✅ AURA test alert — error alerts are working!") };
  });

export const getAdminBusiness = createServerFn({ method: "POST" })
  .middleware([requireAuraAdmin])
  .handler(async ({ context }) => {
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
  .middleware([requireAuraAdmin])
  .inputValidator((d: { table?: string }) => d ?? {})
  .handler(async ({ context, data }) => {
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
  .middleware([requireAuraAdmin])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("max_tasks").select("id,user_id,goal,status,error,steps_done,updated_at").order("updated_at", { ascending: false }).limit(60);
    const { data: u } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const em = new Map((u?.users ?? []).map((x) => [x.id, x.email ?? "—"]));
    return (data ?? []).map((t) => ({ ...t, email: em.get(t.user_id) ?? t.user_id.slice(0, 8) }));
  });

export const setUserUltra = createServerFn({ method: "POST" })
  .middleware([requireAuraAdmin])
  .inputValidator((d: { userId: string; grant: boolean }) => d)
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.grant) {
      await supabaseAdmin.from("aura_subscriptions").upsert({ user_id: data.userId, plan: "ultra", status: "active", current_period_end: new Date(Date.now() + 30 * 864e5).toISOString() }, { onConflict: "user_id,plan" });
    } else {
      await supabaseAdmin.from("aura_subscriptions").update({ status: "cancelled" }).eq("user_id", data.userId).eq("plan", "ultra");
    }
    return { ok: true };
  });

// ───────── Bug detector, health and owner controls ─────────

const ISSUE_STATUSES = ["open", "regressed", "resolved", "muted"] as const;

export const listBugIssues = createServerFn({ method: "POST" })
  .middleware([requireAuraAdmin])
  .inputValidator((d: { status?: string }) => ({ status: ISSUE_STATUSES.includes(d?.status as never) ? (d.status as (typeof ISSUE_STATUSES)[number]) : undefined }))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let q = supabaseAdmin.from("aura_bug_issues")
      .select("id,title,category,severity,status,source,occurrences,user_count,last_route,sample_message,sample_stack,ai_diagnosis,diagnosed_at,first_seen,last_seen,resolved_at")
      .order("last_seen", { ascending: false }).limit(200);
    q = data.status ? q.eq("status", data.status) : q.in("status", ["open", "regressed"]);
    const [{ data: rows, error }, { data: all }] = await Promise.all([
      q,
      supabaseAdmin.from("aura_bug_issues").select("status,severity").in("status", ["open", "regressed"]),
    ]);
    if (error) throw new Error("Couldn't load issues");
    const counts = { open: 0, critical: 0, high: 0, medium: 0, low: 0 };
    for (const r of all ?? []) {
      counts.open++;
      if (r.severity in counts) counts[r.severity as "critical" | "high" | "medium" | "low"]++;
    }
    return { rows: (rows ?? []).map((r) => ({ ...r, ai_diagnosis: r.ai_diagnosis as import("./bugDiagnose.server").Diagnosis | null })), counts };
  });

export const updateBugIssue = createServerFn({ method: "POST" })
  .middleware([requireAuraAdmin])
  .inputValidator((d: { id: string; status: string }) => {
    if (typeof d?.id !== "string" || !ISSUE_STATUSES.includes(d.status as never)) throw new Error("Invalid input");
    return { id: d.id, status: d.status as (typeof ISSUE_STATUSES)[number] };
  })
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("aura_bug_issues")
      .update({ status: data.status, resolved_at: data.status === "resolved" ? new Date().toISOString() : null }).eq("id", data.id);
    if (error) throw new Error("Couldn't update issue");
    return { ok: true };
  });

export const getBugOccurrences = createServerFn({ method: "POST" })
  .middleware([requireAuraAdmin])
  .inputValidator((d: { id: string }) => {
    if (typeof d?.id !== "string") throw new Error("Invalid input");
    return d;
  })
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: issue } = await supabaseAdmin.from("aura_bug_issues").select("fingerprint").eq("id", data.id).maybeSingle();
    if (!issue) return [];
    const { data: rows } = await supabaseAdmin.from("aura_error_logs").select("id,message,route,source,user_email,created_at")
      .eq("fingerprint", issue.fingerprint).order("created_at", { ascending: false }).limit(15);
    return rows ?? [];
  });

export const diagnoseBugIssue = createServerFn({ method: "POST" })
  .middleware([requireAuraAdmin])
  .inputValidator((d: { id: string }) => {
    if (typeof d?.id !== "string") throw new Error("Invalid input");
    return d;
  })
  .handler(async ({ context, data }) => {
    const { diagnoseIssue } = await import("./bugDiagnose.server");
    return diagnoseIssue(data.id);
  });

export const runBugScanNow = createServerFn({ method: "POST" })
  .middleware([requireAuraAdmin])
  .handler(async ({ context }) => {
    const { runBugScan } = await import("./bugScan.server");
    return runBugScan();
  });

export const getHealthStatus = createServerFn({ method: "POST" })
  .middleware([requireAuraAdmin])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    const { data, error } = await supabaseAdmin.from("aura_health_checks").select("check_id,label,ok,latency_ms,detail,created_at")
      .gte("created_at", since).order("created_at", { ascending: false }).limit(2000);
    if (error) throw new Error("Health history could not be loaded");
    const [{ CHECK_IDS }, { healthSnapshot }] = await Promise.all([import("./bugScan.server"), import("./auraDiagnostics")]);
    return healthSnapshot(CHECK_IDS, data ?? []);
  });

export const getAdminSettings = createServerFn({ method: "POST" })
  .middleware([requireAuraAdmin])
  .handler(async ({ context }) => {
    const { getAppSettings } = await import("./appSettings.server");
    return getAppSettings();
  });

export const saveAdminSettings = createServerFn({ method: "POST" })
  .middleware([requireAuraAdmin])
  .inputValidator((d: Record<string, unknown>) => {
    if (!d || typeof d !== "object") throw new Error("Invalid input");
    return d;
  })
  .handler(async ({ context, data }) => {
    const { saveAppSettings } = await import("./appSettings.server");
    return saveAppSettings(data, String((context.claims as { email?: string }).email ?? "admin"));
  });

/** AURA learning: admins review candidates and export approved, versioned SFT/DPO data. */
export const reviewLearningExample = createServerFn({ method: "POST" })
  .middleware([requireAuraAdmin])
  .inputValidator((d: { id: string; status: "approved" | "rejected" | "candidate" }) => {
    if (!/^[0-9a-f-]{36}$/i.test(d?.id ?? "") || !["approved", "rejected", "candidate"].includes(d?.status)) throw new Error("Invalid review.");
    return d;
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let update = supabaseAdmin.from("aura_learning_examples").update({ status: data.status, updated_at: new Date().toISOString() }).eq("id", data.id);
    // Approval needs recorded consent; examples saved before consent existed can only be rejected.
    if (data.status === "approved") update = update.not("consent_id", "is", null);
    const { data: changed, error } = await update.select("id");
    if (error) throw new Error("Couldn't update the example.");
    if (!changed?.length) throw new Error("This example has no recorded consent and cannot be approved.");
    return { ok: true };
  });

export const exportLearningDataset = createServerFn({ method: "POST" })
  .middleware([requireAuraAdmin])
  .inputValidator((d: { version: string }) => {
    if (!/^[\w.-]{1,40}$/.test(d?.version ?? "")) throw new Error("Invalid dataset version.");
    return d;
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: approved, error } = await supabaseAdmin.from("aura_learning_examples").select("id,prompt,answer,rating,status,provider,model,consent_id").eq("status", "approved").not("consent_id", "is", null).limit(5000);
    if (error) throw new Error("Couldn't read learning examples.");
    const { buildTrainingDataset, consentedRows } = await import("./auraLearning");
    // Withdrawn consent removes a user's examples from every future export.
    const consentIds = [...new Set((approved ?? []).map(r => r.consent_id).filter((id): id is string => !!id))];
    const active: string[] = [];
    for (let i = 0; i < consentIds.length; i += 100) {
      const { data: live, error: consentError } = await supabaseAdmin.from("aura_learning_consents").select("id").in("id", consentIds.slice(i, i + 100)).is("revoked_at", null);
      if (consentError) throw new Error("Couldn't verify learning consent.");
      active.push(...(live ?? []).map(c => c.id));
    }
    const rows = consentedRows(approved ?? [], active);
    const dataset = buildTrainingDataset(rows.map(r => ({ ...r, rating: r.rating as "up" | "down" })), data.version);
    const exported = rows.map(r => r.id);
    for (let i = 0; i < exported.length; i += 100) {
      await supabaseAdmin.from("aura_learning_examples").update({ dataset_version: data.version }).in("id", exported.slice(i, i + 100)).is("dataset_version", null);
    }
    return dataset;
  });

/** App Builder tab: build results and the record of every AI engine over the chosen number of days. */
export const getAdminAppBuilder = createServerFn({ method: "POST" })
  .middleware([requireAuraAdmin])
  .inputValidator((d: { days?: number }) => ({ days: Math.min(30, Math.max(1, Math.floor(Number(d?.days) || 7))) }))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - data.days * 86400_000).toISOString();
    const [builds, engines] = await Promise.all([
      supabaseAdmin.from("aura_app_builds").select("created_at,kind,outcome,duration_ms,repaired,issues,prompt_chars,app_chars,error")
        .gte("created_at", since).order("created_at", { ascending: false }).limit(1000),
      supabaseAdmin.from("aura_provider_events").select("created_at,provider,model,task,outcome,total_ms")
        .gte("created_at", since).order("created_at", { ascending: false }).limit(1000),
    ]);
    if (builds.error || engines.error) throw new Error("App builder history could not be loaded");
    const [{ summarizeBuilds, summarizeEngines }, { codingModels }, { getAppSettings }, { coderModelList }] = await Promise.all([
      import("./appBuildStats"), import("./auraFleet.server"), import("./appSettings.server"), import("./appSettings"),
    ]);
    const settings = await getAppSettings();
    return {
      days: data.days,
      enabled: settings.app_builder_enabled,
      models: codingModels("lite", coderModelList(settings.coder_models)),
      ownerModels: coderModelList(settings.coder_models).length > 0,
      summary: summarizeBuilds(builds.data ?? []),
      recent: (builds.data ?? []).slice(0, 40),
      engines: summarizeEngines(engines.data ?? []),
      // Both lists stop at the newest 1,000 rows; say so rather than show a short total as complete.
      capped: (builds.data?.length ?? 0) >= 1000 || (engines.data?.length ?? 0) >= 1000,
    };
  });
