import { describe, expect, it } from "vitest";
import { SkyTask } from "./skyTask";
import { brainPrompt } from "./skyBrain";
import { skyContinue } from "./skyProtocol";

describe("bounded, task-local recovery", () => {
  it("keeps the actual goal and previous failures for arbitrary multilingual requests", () => {
    for (const goal of ["Export the unfamiliar report", "కొత్త యాప్‌లో సెట్టింగ్ మార్చు", "नई फ़ाइल सेव करो"]) {
      const t = new SkyTask(); t.heard(goal); t.stepStarted(); t.stepEnded();
      t.plan("Inspect menus, find export, verify the saved file");
      t.attempted("click Export", "control vanished", false);
      expect(t.brief().goal).toBe(goal);
      expect(skyContinue(t.brief())).toContain("control vanished");
      expect(t.brief().plan).toContain("verify");
    }
  });
  it("plans only after consecutive failures, once per observed screen, at most twice", () => {
    const t = new SkyTask();
    t.attempted("a", "miss", false); expect(t.shouldReplan("screen-a")).toBe(false);
    t.attempted("b", "miss", false); expect(t.shouldReplan("screen-a")).toBe(true);
    t.attempted("c", "miss", false); t.attempted("d", "miss", false);
    expect(t.shouldReplan("screen-a")).toBe(false);
    expect(t.shouldReplan("screen-b")).toBe(true);
    t.attempted("e", "miss", false); t.attempted("f", "miss", false);
    expect(t.shouldReplan("screen-c")).toBe(false);
  });
  it("a successful execution breaks a failure streak and a new task forgets prior routes", () => {
    const t = new SkyTask();
    t.attempted("a", "miss", false); t.attempted("b", "worked", true);
    t.attempted("c", "miss", false); expect(t.shouldReplan("screen")).toBe(false);
    t.end(); expect(t.recoveryNote()).toBe(""); expect(t.shouldReplan("screen")).toBe(false);
  });
  it("a failed one-step task cannot become done by repeating finish or merely looking", () => {
    const t = new SkyTask(); t.stepStarted(); t.outcome(false); t.stepEnded();
    expect(t.mayFinish("done", "all done")).toContain("did not go through");
    t.outcome(true, true);
    expect(t.mayFinish("done", "all done")).toContain("did not go through");
    expect(t.mayFinish("need_user", "")).toBeNull();
    t.outcome(true); expect(t.mayFinish("done", "file saved and read back")).toBeNull();
  });
  it("bounds observation memory rather than letting long tasks grow indefinitely", () => {
    const t = new SkyTask();
    for (let i = 0; i < 100; i++) t.attempted(`step ${i}`, "x".repeat(500), false);
    expect(t.recoveryNote().split("\n")).toHaveLength(12);
    expect(t.recoveryNote()).not.toContain("step 0:");
  });
  it("plans exploration and observable completion without inventing controls or undoing irreversible actions", () => {
    const p = brainPrompt({ kind: "plan", ask: "Export an unfamiliar report", note: "Export menu absent" });
    expect(p.system).toContain("observable end state");
    expect(p.system).toContain("inspect the current controls");
    expect(p.system).toContain("never repeat or undo sends");
    expect(p.user).toContain("Export menu absent");
  });
});