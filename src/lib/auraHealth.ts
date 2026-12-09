import { withAbort } from "./auraAsync";
import type { Severity } from "./appSettings";

export type HealthCheck = { id: string; label: string; severity: Severity; run: (signal: AbortSignal) => Promise<string> };
export type HealthResult = { id: string; label: string; ok: boolean; latencyMs: number; detail: string; severity: Severity };

/** Bound fanout and each check, including adapters that never settle on abort. */
export async function executeHealthChecks(checks: HealthCheck[], signal: AbortSignal, timeoutMs = 15_000): Promise<HealthResult[]> {
  const results = new Map<number, HealthResult>();
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(4, checks.length) }, async () => {
    while (next < checks.length) {
      signal.throwIfAborted();
      const index = next++;
      const check = checks[index];
      if (!check) continue;
      const started = Date.now();
      const ctl = new AbortController();
      const local = AbortSignal.any([signal, ctl.signal]);
      const timer = setTimeout(() => ctl.abort(new DOMException("Health check timed out", "TimeoutError")), timeoutMs);
      try {
        const detail = await withAbort(Promise.resolve().then(() => check.run(local)), local);
        local.throwIfAborted();
        if (!detail.trim()) throw new Error("The check returned no completion evidence");
        results.set(index, { id: check.id, label: check.label, ok: true, latencyMs: Date.now() - started, detail, severity: check.severity });
      } catch (error) {
        signal.throwIfAborted();
        if (error && typeof error === "object" && "skipped" in error && error.skipped) continue;
        const detail = local.aborted ? "Check did not complete within its time budget" : error instanceof Error ? error.message : "Check failed";
        results.set(index, { id: check.id, label: check.label, ok: false, latencyMs: Date.now() - started, detail: detail.slice(0, 300), severity: check.severity });
      } finally { clearTimeout(timer); ctl.abort(); }
    }
  }));
  return [...results.entries()].sort(([a], [b]) => a - b).map(([, result]) => result);
}