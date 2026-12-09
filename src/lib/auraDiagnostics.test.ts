import { describe, expect, it } from "vitest";
import { diagnosisEvidence, healthSnapshot, redactDiagnostic, type HealthSample } from "./auraDiagnostics";

const now = Date.parse("2026-12-09T03:00:00Z");
const registry = [{ id: "chat", label: "Chat" }, { id: "live", label: "Live" }];
const sample = (index = 0, latency = 200, ok = true): HealthSample => ({ check_id: "chat", label: "Chat", ok, latency_ms: latency, detail: "complete", created_at: new Date(now - index * 60_000).toISOString() });
describe("diagnostic privacy and health evidence", () => {
  it("removes bearer credentials, URL queries, password fields and standalone keys", () => {
    const raw = 'HTTP 429 https://example.org/api?key=private#token Bearer abc.secret-token password="privatepass" sk-1234567890';
    const redacted = redactDiagnostic(raw);
    for (const secret of ["private", "abc.secret-token", "privatepass", "sk-1234567890"]) expect(redacted).not.toContain(secret);
    expect(redacted).toContain("HTTP 429");
  });
  it("removes email addresses from evidence sent for AI diagnosis", () => {
    expect(diagnosisEvidence("customer+test@example.org failed HTTP 500")).toBe("[private-email] failed HTTP 500");
  });
  it("never considers missing checks passing", () => {
    const snapshot = healthSnapshot(registry, [sample()], now);
    expect(snapshot.coverage).toBe(1); expect(snapshot.total).toBe(2);
    expect(snapshot.checks[1]?.state).toBe("not_checked"); expect(snapshot.checks[1]?.ok).toBe(false);
  });
  it("marks old successes stale rather than healthy", () => {
    const snapshot = healthSnapshot(registry, [sample(80)], now);
    expect(snapshot.stale).toBe(true); expect(snapshot.checks[0]?.state).toBe("stale"); expect(snapshot.coverage).toBe(0);
  });
  it("detects sustained latency shift against a robust historical baseline", () => {
    const rows = Array.from({ length: 14 }, (_, index) => sample(index, index < 3 ? 2400 : 200));
    const check = healthSnapshot(registry, rows, now).checks[0];
    expect(check?.state).toBe("slow"); expect(check?.baselineMs).toBe(200); expect(check?.p95Ms).toBe(2400);
  });
  it("does not treat a single spike or sparse observations as sustained degradation", () => {
    const rows = Array.from({ length: 14 }, (_, index) => sample(index, index === 0 ? 5000 : 200));
    expect(healthSnapshot(registry, rows, now).checks[0]?.slow).toBe(false);
    expect(healthSnapshot(registry, [sample(0,5000),sample(1,5000)], now).checks[0]?.slow).toBe(false);
  });
  it("requires three measured healthy observations to resolve a performance incident", () => {
    const rows = Array.from({ length: 14 }, (_, index) => sample(index, index === 1 || index === 2 ? 5000 : 200));
    expect(healthSnapshot(registry, rows, now).checks[0]?.recovered).toBe(false);
    expect(healthSnapshot(registry, rows.map(row => ({ ...row, latency_ms: 200 })), now).checks[0]?.recovered).toBe(true);
  });
  it("gives failed checks priority over speed and labels percentages as sampled success", () => {
    const check = healthSnapshot(registry, [sample(0,5000,false),sample(1,200)], now).checks[0];
    expect(check?.state).toBe("failing"); expect(check?.successRate).toBe(50); expect(check?.p95Ms).toBe(200);
  });
});