import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import report from "../../training/aura-controller/report.json";
import { predictController } from "./auraController";

const rows = readFileSync("training/aura-controller/benchmark_controller.jsonl", "utf8")
  .trim().split("\n").map((l) => JSON.parse(l) as { text: string; language: string; intent: string });

describe("fresh 520-row controller benchmark (served TypeScript path)", () => {
  const labelled = rows.filter((r) => r.intent !== "ambiguous");
  const predictions = labelled.map((r) => ({ r, p: predictController(r.text) }));

  it("matches the Python-reported raw and served intent metrics exactly", () => {
    const fresh = report.freshBenchmark.candidate.intent;
    const correct = predictions.filter(({ r, p }) => p.intent.label === r.intent).length;
    const accepted = predictions.filter(({ p }) => p.intent.accepted).length;
    expect(correct / labelled.length).toBeCloseTo(fresh.accuracy, 10);
    expect(accepted).toBe(fresh.acceptedCount);
  });

  it("served (accepted) intent decisions stay highly precise", () => {
    const accepted = predictions.filter(({ p }) => p.intent.accepted);
    const right = accepted.filter(({ r, p }) => p.intent.label === r.intent).length;
    expect(right / accepted.length).toBeGreaterThanOrEqual(0.95);
  });

  it("native-script inputs never pass the serving gate", () => {
    for (const r of rows.filter((x) => /[\u0900-\u097F\u0C00-\u0C7F]/u.test(x.text)))
      expect(predictController(r.text).intent.accepted).toBe(false);
  });
});
