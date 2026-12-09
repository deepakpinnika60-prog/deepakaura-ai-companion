/** Redact credentials before persistence, alerts and model diagnosis. Not a general DLP guarantee. */
export function redactDiagnostic(text: string): string {
  return text
    .replace(/(https?:\/\/)[^\s"'<>]+/gi, raw => {
      try { const url = new URL(raw); url.username = ""; url.password = ""; url.search = ""; url.hash = ""; return url.href; }
      catch { return "[redacted-url]"; }
    })
    .replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi, "Bearer [redacted]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[redacted-token]")
    .replace(/\b(?:sk-[A-Za-z0-9_-]{8,}|AIza[A-Za-z0-9_-]{15,}|gh[pousr]_[A-Za-z0-9_]{10,}|sb_secret_[A-Za-z0-9_-]{8,})\b/g, "[redacted-key]")
    .replace(/(["']?(?:api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret|authorization|otp|card[_-]?number)["']?\s*[:=]\s*)(?:"[^"\n]*"|'[^'\n]*'|[^\s,;}]+)/gi, "$1[redacted]");
}

export function diagnosisEvidence(text: string): string {
  return redactDiagnostic(text).replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[private-email]");
}

export type HealthSample = { check_id: string; label: string; ok: boolean; latency_ms: number | null; detail: string | null; created_at: string };
const quantile = (values: number[], fraction: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)] ?? null;
};
export function healthSnapshot(registry: { id: string; label: string }[], samples: HealthSample[], now = Date.now()) {
  const sorted = samples.filter(row => Number.isFinite(Date.parse(row.created_at))).sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const checks = registry.map(check => {
    const rows = sorted.filter(row => row.check_id === check.id);
    const latest = rows[0];
    const stale = !latest || now - Date.parse(latest.created_at) > 75 * 60_000;
    const latency = rows.filter(row => row.ok && row.latency_ms !== null && Number.isFinite(row.latency_ms) && row.latency_ms >= 0).map(row => row.latency_ms ?? 0);
    // Compare three latest successes with a prior baseline; one spike or sparse history isn't an anomaly.
    const prior = latency.slice(3);
    const baseline = prior.length >= 8 ? quantile(prior, 0.5) : null;
    const mad = baseline === null ? null : quantile(prior.map(value => Math.abs(value - baseline)), 0.5);
    const threshold = baseline === null ? null : Math.max(baseline * 2, baseline + 6 * (mad ?? 0), 1000);
    const slow = !stale && rows.slice(0,3).length === 3 && rows.slice(0,3).every(row => row.ok && row.latency_ms !== null && threshold !== null && row.latency_ms > threshold);
    const recovered = !stale && rows.slice(0,3).length === 3 && rows.slice(0,3).every(row => row.ok && row.latency_ms !== null && threshold !== null && row.latency_ms <= threshold);
    return {
      id: check.id, label: check.label, ok: latest?.ok ?? false, state: !latest ? "not_checked" as const : stale ? "stale" as const : !latest.ok ? "failing" as const : slow ? "slow" as const : "passing" as const,
      latencyMs: latest?.latency_ms ?? null, detail: latest ? redactDiagnostic(latest.detail ?? "") : "Not checked or not configured", at: latest?.created_at ?? null,
      runs: rows.length, passed: rows.filter(row => row.ok).length, recent: rows.slice(0,24).map(row => row.ok).reverse(),
      successRate: rows.length ? Math.round(rows.filter(row => row.ok).length / rows.length * 1000) / 10 : null,
      p95Ms: quantile(latency, 0.95), baselineMs: baseline, slow, recovered,
    };
  });
  const lastRun = sorted[0]?.created_at ?? null;
  return { checks, lastRun, stale: !lastRun || now - Date.parse(lastRun) > 75 * 60_000, coverage: checks.filter(check => check.state === "passing" || check.state === "slow" || check.state === "failing").length, total: registry.length };
}