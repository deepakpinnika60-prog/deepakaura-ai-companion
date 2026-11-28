import { describe, expect, it } from "vitest";
import { modeOf } from "./maxCore";
describe("MAX modes", () => {
  it("reads simulate", () => expect(modeOf("[Simulate] cafe or kitchen").mode).toBe("simulate"));
  it("reads swarm", () => expect(modeOf("[Swarm] launch plan").mode).toBe("swarm"));
  it("reads engineer", () => expect(modeOf("[Engineer] build a todo app").mode).toBe("engineer"));
  it("reads project name", () => { const m = modeOf("[Project: My App] add login"); expect(m.project).toBe("My App"); expect(m.text).toBe("add login"); });
  it("plain goal has no mode", () => expect(modeOf("compare phones").mode).toBeNull());
});
import { evaluateTasks, isPaused } from "./maxCore";
describe("MAX modes 2", () => {
  it("reads verify and data", () => { expect(modeOf("[Verify] x claim").mode).toBe("verify"); expect(modeOf("[Data] sales").mode).toBe("data"); });
  it("far lease means paused", () => expect(isPaused({ status: "running", lease_until: new Date(Date.now() + 5 * 86_400_000).toISOString() })).toBe(true));
  it("short lease is not paused", () => expect(isPaused({ status: "running", lease_until: new Date(Date.now() + 60_000).toISOString() })).toBe(false));
  it("completion rate counts done over ended", () => {
    const t = (status: string) => ({ status, goal: "g goal", plan: [], result: null, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:05:00Z" });
    const ev = evaluateTasks([t("done"), t("done"), t("done"), t("failed"), t("running")]);
    expect(ev.finished).toBe(4); expect(ev.completion).toBe(0.75);
  });
});

it("reads desktop workflow tag", () => { expect(modeOf("[Desktop] expenses to pdf").mode).toBe("desktop"); expect(modeOf("[Workflow] x").mode).toBe("desktop"); });
it("auto-detects untagged multi-app workflows", () => {
  expect(modeOf("Read my bank statement, make an Excel with a pie chart, export PDF and draft an email").mode).toBe("desktop");
  expect(modeOf("నా స్టేట్‌మెంట్ చూసి ఎక్సెల్ చార్ట్ వేసి PDF రిపోర్ట్ చేసి ఈమెయిల్ డ్రాఫ్ట్ పెట్టు").mode).toBe("desktop");
  expect(modeOf("What is the capital of France?").mode).toBe(null);
  expect(modeOf("Write an email to my boss").mode).toBe(null);
});
