/**
 * Bug detector scan: actively tests what real users depend on, every 30 minutes (managed schedule)
 * and on demand from the admin panel. A failing check opens or updates a health issue and alerts
 * the owner; a passing check resolves its issue automatically. Checks use cheap key/status calls,
 * never anything that charges users or changes their data.
 */
import type { Severity } from "@/lib/appSettings";
import { executeHealthChecks, type HealthCheck } from "./auraHealth";
import { withAbort } from "./auraAsync";
import { healthSnapshot, redactDiagnostic } from "./auraDiagnostics";

export type CheckResult = { id: string; label: string; ok: boolean; latencyMs: number; detail: string; severity: Severity };

type Check = HealthCheck;

const env = (k: string) => process.env[k]?.trim() ?? "";

async function httpOk(url: string, init: RequestInit, signal: AbortSignal): Promise<string> {
  const res = await fetch(url, { ...init, signal, redirect: "manual" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return `HTTP ${res.status}`;
}

function skip(name: string): never {
  throw Object.assign(new Error(`${name} is not configured`), { skipped: true });
}

const LIVE_WS = "generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained";

/** Opens a Live socket with the setup-locked token and waits for setupComplete; sends no audio. */
async function openLiveSocket(token: string, signal: AbortSignal): Promise<string> {
  const query = `access_token=${encodeURIComponent(token)}`;
  let ws: WebSocket;
  // Cloudflare Workers open client sockets through fetch + Upgrade; other runtimes use the constructor.
  const res = await fetch(`https://${LIVE_WS}?${query}`, { headers: { Upgrade: "websocket" }, signal }).catch(() => null);
  const upgraded = (res as unknown as { webSocket?: WebSocket & { accept?: () => void } } | null)?.webSocket;
  if (upgraded) { upgraded.accept?.(); ws = upgraded; }
  else ws = new WebSocket(`wss://${LIVE_WS}?${query}`);
  return new Promise<string>((resolve) => {
    let done = false;
    const onAbort = () => finish("timed out");
    const finish = (v: string) => { if (done) return; done = true; clearTimeout(timer); signal.removeEventListener("abort", onAbort); try { ws.close(1000); } catch { /* closed */ } resolve(v); };
    const timer = setTimeout(() => finish("no setup reply within 10 s"), 10_000);
    signal.addEventListener("abort", onAbort, { once: true });
    if (signal.aborted) { finish("timed out"); return; }
    const send = () => { try { ws.send(JSON.stringify({ setup: {} })); } catch { finish("could not send setup"); } };
    if (upgraded || ws.readyState === 1) send(); else ws.addEventListener("open", send);
    ws.addEventListener("message", async (e: MessageEvent) => {
      const raw = typeof e.data === "string" ? e.data : e.data instanceof ArrayBuffer ? new TextDecoder().decode(e.data) : await new Response(e.data as Blob).text();
      try {
        const payload: unknown = JSON.parse(raw);
        if (payload && typeof payload === "object" && "setupComplete" in payload) finish("ok");
      } catch { finish("invalid setup response"); }
    });
    ws.addEventListener("close", (e: CloseEvent) => finish(`closed ${e.code}${e.reason ? ` — ${e.reason.slice(0, 120)}` : ""}`));
    ws.addEventListener("error", () => finish("socket error"));
  });
}

const CHECKS: Check[] = [
  {
    id: "live-setup", label: "AURA Live connection setup", severity: "critical",
    run: async (signal) => {
      const { buildLiveInstruction, buildLiveSetup, liveVoiceFor } = await import("@/lib/auraLivePrompt");
      const { liveCredentials } = await import("@/lib/auraLiveKeys.server");
      const { probeLiveReadiness } = await import("./auraLiveHealth.server");
      const credentials = liveCredentials(process.env, "ultra");
      if (!credentials.length) skip("Gemini Live key");
      const instruction = buildLiveInstruction({ personaLabel: "AURA", personality: "", userName: "", memories: [], customInstructions: "", history: [] });
      return probeLiveReadiness(credentials, buildLiveSetup({ instruction, voiceName: liveVoiceFor("aura") }), signal, openLiveSocket);
    },
  },
  ...(["lite", "ultra"] as const).map((tier): Check => ({
    id: `chat-${tier}`, label: `Chat answers (AURA ${tier === "lite" ? "Lite" : "Ultra"})`, severity: "critical",
    run: async (signal) => {
      const { fleetStream } = await import("@/lib/auraFleet.server");
      let model = "";
      let answer = "";
      for await (const piece of fleetStream({ messages: [{ role: "user", content: "Reply with the single word OK." }], maxTokens: 8, signal, tier, onModel: (m) => { model = `${m.provider}/${m.model}`; } })) {
        answer += piece;
      }
      if (answer.trim()) return `completed via ${model || "fleet"}`;
      throw new Error("no answer from any provider");
    },
  })),
  {
    id: "stt", label: "Speech-to-text service access", severity: "high",
    run: async (signal) => {
      if (env("GROQ_API_KEY")) return httpOk("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${env("GROQ_API_KEY")}` } }, signal);
      if (env("DEEPGRAM_API_KEY")) return httpOk("https://api.deepgram.com/v1/projects", { headers: { Authorization: `Token ${env("DEEPGRAM_API_KEY")}` } }, signal);
      skip("Speech-to-text key");
    },
  },
  {
    id: "tts", label: "Text-to-speech service access", severity: "medium",
    run: async (signal) => {
      if (env("ELEVENLABS_API_KEY")) return httpOk("https://api.elevenlabs.io/v1/models", { headers: { "xi-api-key": env("ELEVENLABS_API_KEY") } }, signal);
      if (env("DEEPGRAM_API_KEY")) return httpOk("https://api.deepgram.com/v1/projects", { headers: { Authorization: `Token ${env("DEEPGRAM_API_KEY")}` } }, signal);
      skip("Text-to-speech key");
    },
  },
  {
    id: "email", label: "Login code emails", severity: "critical",
    run: async (signal) => {
      if (!env("RESEND_API_KEY")) skip("Resend key");
      const res = await fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}` }, signal, redirect: "manual" });
      if (!res.ok) throw new Error(`Resend HTTP ${res.status}`);
      const d = (await res.json().catch(() => ({}))) as { data?: { name?: string; status?: string }[] };
      const domain = d.data?.find((x) => x.name === "auramax.space");
      if (!domain) throw new Error("The configured sending domain is missing from this email account");
      if (domain.status !== "verified") throw new Error(`sending domain is ${domain.status}`);
      return "domain verified (delivery not tested)";
    },
  },
  ...([["/", "Home chat"], ["/meetings", "Meetings"], ["/max", "MAX"]] as const).map(([path, name]): Check => ({
    id: `page-${name.toLowerCase().replace(/\s+/g, "-")}`, label: `${name} page opens`, severity: path === "/" ? "critical" : "high",
    run: async (signal) => {
      const { SITE_URL } = await import("@/lib/siteUrl");
      const res = await fetch(`${SITE_URL}${path}`, { signal, headers: { "User-Agent": "AURA-BugDetector/1.0" } });
      const html = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (!/<html/i.test(html) || /Internal Server Error|Something went wrong/i.test(html.slice(0, 4000))) throw new Error("page loaded without the app");
      return `HTTP ${res.status}`;
    },
  })),
  {
    id: "database", label: "Database", severity: "critical",
    run: async () => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error } = await supabaseAdmin.from("aura_settings").select("id").limit(1);
      if (error) throw new Error("database read failed");
      return "reachable";
    },
  },
  {
    id: "max-stuck", label: "MAX tasks keep moving", severity: "high",
    run: async () => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const before = new Date(Date.now() - 30 * 60_000).toISOString();
      const far = new Date(Date.now() + 7 * 864e5).toISOString();
      // Paused tasks hold a far-future lease on purpose (maxCore PAUSE_MS) and are not stuck.
      const { count, error } = await supabaseAdmin.from("max_tasks").select("id", { count: "exact", head: true })
        .in("status", ["queued", "running"]).lt("updated_at", before).or(`lease_until.is.null,lease_until.lt.${far}`);
      if (error) throw new Error("couldn't read MAX tasks");
      if (count) throw new Error(`${count} MAX task(s) have not moved for 30+ minutes`);
      return "no stuck tasks";
    },
  },
  {
    id: "payments-waiting", label: "Payments reviewed in time", severity: "medium",
    run: async () => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const before = new Date(Date.now() - 12 * 3600_000).toISOString();
      const { count, error } = await supabaseAdmin.from("aura_payment_requests").select("id", { count: "exact", head: true }).eq("status", "pending").lt("created_at", before);
      if (error) throw new Error("couldn't read payments");
      if (count) throw new Error(`${count} payment(s) waiting over 12 hours for approval`);
      return "none waiting";
    },
  },
];

export const CHECK_IDS = CHECKS.map((c) => ({ id: c.id, label: c.label }));

/** Stable issue text per check, so the same failing check updates one issue. */
export const checkMessage = (label: string) => `Health check failed: ${label}`;

export async function runBugScan(): Promise<{ runId: string; results: CheckResult[]; notChecked: number }> {
  const runId = crypto.randomUUID();
  const signal = AbortSignal.timeout(55_000);
  const done = (await executeHealthChecks(CHECKS, signal)).map(result => ({ ...result, detail: redactDiagnostic(result.detail) }));
  if (!done.length) throw new Error("No checks completed; scan has no evidence");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await withAbort(Promise.resolve(supabaseAdmin.from("aura_health_checks").insert(done.map((r) => ({ run_id: runId, check_id: r.id, label: r.label, ok: r.ok, latency_ms: r.latencyMs, detail: r.detail })))), signal);
  if (error) throw new Error("Health results could not be saved; scan is not recorded as successful");
  await withAbort(Promise.resolve(supabaseAdmin.from("aura_health_checks").delete().lt("created_at", new Date(Date.now() - 14 * 864e5).toISOString())), signal);

  const { reportError } = await import("@/lib/errorReport.server");
  const { classifyError } = await import("@/lib/bugDetector");
  const passed: string[] = [];
  await Promise.all(done.map(async (r) => {
    const message = checkMessage(r.label);
    if (!r.ok) {
      const saved = await withAbort(reportError({ message, stack: r.detail, route: `health:${r.id}`, source: "health", severity: r.severity }), signal);
      if (!saved) throw new Error("A failing check could not be recorded in Bug Detector");
    }
    else passed.push(classifyError({ message, source: "health", route: `health:${r.id}`, severity: r.severity }).fingerprint);
  }));
  // A check that passes again closes its issue on its own; a later failure reopens it as "came back".
  if (passed.length) {
    const { error: updateError } = await withAbort(Promise.resolve(supabaseAdmin.from("aura_bug_issues").update({ status: "resolved", resolved_at: new Date().toISOString() })
      .in("fingerprint", passed).in("status", ["open", "regressed"])), signal);
    if (updateError) throw new Error("Health results saved, but issue status updates failed");
  }
  const { data: history, error: historyError } = await withAbort(Promise.resolve(supabaseAdmin.from("aura_health_checks").select("check_id,label,ok,latency_ms,detail,created_at")
    .gte("created_at", new Date(Date.now() - 24 * 3600_000).toISOString()).order("created_at", { ascending: false }).limit(2000)), signal);
  if (historyError) throw new Error("Performance history could not be checked");
  const snapshot = healthSnapshot(CHECK_IDS, history ?? []);
  const recovered: string[] = [];
  await Promise.all(snapshot.checks.map(async check => {
    const message = `Sustained slow health check: ${check.label}`;
    const route = `performance:${check.id}`;
    if (check.slow) {
      const saved = await withAbort(reportError({ message, stack: `Three consecutive checks exceed the historical baseline; baseline ${check.baselineMs} ms, latest ${check.latencyMs} ms, sampled P95 ${check.p95Ms} ms`, route, source: "health", severity: "medium" }), signal);
      if (!saved) throw new Error("Performance issue could not be recorded");
    } else if (check.recovered) recovered.push(classifyError({ message, route, source: "health", severity: "medium" }).fingerprint);
  }));
  if (recovered.length) {
    const { error: recoveryError } = await withAbort(Promise.resolve(supabaseAdmin.from("aura_bug_issues").update({ status: "resolved", resolved_at: new Date().toISOString() }).in("fingerprint", recovered).in("status", ["open", "regressed"])), signal);
    if (recoveryError) throw new Error("Performance recovery could not be saved");
  }
  return { runId, results: done, notChecked: CHECKS.length - done.length };
}
