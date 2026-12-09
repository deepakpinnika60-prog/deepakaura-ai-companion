import { describe, expect, it } from "vitest";
import { needsCritique, quickGoal, quickPlan, parsePlan } from "./maxCore";

describe("MAX takes time that matches the task", () => {
  it("does not interpret negative tool constraints as a research/file request", () => {
    expect(quickGoal("Explain recursion with a simple everyday analogy in four sentences. No web research or files.")).toBe(true);
    expect(quickGoal("Write a greeting. Without internet or files.")).toBe(true);
    expect(quickGoal("Compare phone prices. No web research.")).toBe(false);
  });
  it("prevents a planner or fallback from overriding excluded web research", () => {
    const goal = "Compare the supplied numbers without web research";
    expect(parsePlan('[{"role":"researcher","title":"Look up","brief":"Search"}]', goal).some(step => step.role === "researcher")).toBe(false);
    expect(parsePlan("invalid", goal).some(step => step.role === "researcher")).toBe(false);
  });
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
