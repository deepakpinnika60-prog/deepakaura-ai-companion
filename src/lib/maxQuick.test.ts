import { describe, expect, it } from "vitest";
import { needsCritique, quickGoal, quickPlan } from "./maxCore";

describe("MAX takes time that matches the task", () => {
  it("treats short self-contained asks as quick", () => {
    expect(quickGoal("Explain recursion with a simple example")).toBe(true);
    expect(quickGoal("Write a birthday wish for my sister in Telugu")).toBe(true);
  });
  it("keeps research, files and tagged modes on the full plan", () => {
    expect(quickGoal("Compare iPhone 16 vs Galaxy S25 prices in India")).toBe(false);
    expect(quickGoal("Summarise my attached notes", { inputs: true })).toBe(false);
    expect(quickGoal("[Swarm] Launch plan for an edtech app")).toBe(false);
  });
  it("a quick plan is one answer plus the final review", () => {
    expect(quickPlan("Explain recursion").map((s) => s.role)).toEqual(["writer", "reviewer"]);
  });
  it("only plans with 5+ work steps get the extra self-check", () => {
    const steps = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, role: "writer" as const, title: "t", brief: "b", status: "pending" as const, attempts: 0 }));
    expect(needsCritique(steps(3))).toBe(false);
    expect(needsCritique(steps(5))).toBe(true);
  });
});
