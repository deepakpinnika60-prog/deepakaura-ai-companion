import { describe, expect, it, vi } from "vitest";
import { executeHealthChecks, type HealthCheck } from "./auraHealth";
const check = (id: string, run: HealthCheck["run"]): HealthCheck => ({ id, label: id, severity: "high", run });
describe("health execution contracts", () => {
  it("caps concurrent probes at four and returns deterministic check order", async () => {
    let active = 0, peak = 0;
    const checks = Array.from({ length: 12 }, (_, i) => check(String(i), async () => { active++; peak = Math.max(peak, active); await new Promise(resolve => setTimeout(resolve, 5)); active--; return "completed"; }));
    const result = await executeHealthChecks(checks, new AbortController().signal);
    expect(peak).toBe(4); expect(result.map(r => r.id)).toEqual(checks.map(c => c.id)); expect(result.every(r => r.ok)).toBe(true);
  });
  it("fails empty results and stuck adapters rather than showing green", async () => {
    const result = await executeHealthChecks([check("empty", async () => ""), check("hung", () => new Promise(() => {}))], new AbortController().signal, 25);
    expect(result.map(r => r.ok)).toEqual([false, false]);
    expect(result[1]?.detail).toContain("time budget");
  });
  it("does not turn an unknown rejection value into a crashed scan", async () => {
    const result = await executeHealthChecks([check("null", async () => { throw null; })], new AbortController().signal);
    expect(result[0]?.ok).toBe(false);
  });
  it("never treats skipped configuration as a passing check", async () => {
    const result = await executeHealthChecks([check("unset", async () => { throw { skipped: true }; })], new AbortController().signal);
    expect(result).toEqual([]);
  });
  it("does not start queued work after cancellation", async () => {
    const ctl = new AbortController(); ctl.abort(new Error("Stopped")); const run = vi.fn();
    await expect(executeHealthChecks([check("not run", run)], ctl.signal)).rejects.toThrow("Stopped"); expect(run).not.toHaveBeenCalled();
  });
});