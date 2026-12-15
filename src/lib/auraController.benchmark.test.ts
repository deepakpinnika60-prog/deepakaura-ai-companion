import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import weights from "./auraController.weights.json";
import report from "../../training/aura-controller/report.json";
import { predictController } from "./auraController";

const rows = readFileSync("training/aura-controller/benchmark_controller.jsonl", "utf8")
  .trim().split("\n").map((l) => JSON.parse(l) as { text: string; language: string; intent: string });

describe("fresh 520-row controller benchmark (served TypeScript path)", () => {
  const labelled = rows.filter((r) => r.intent !== "ambiguous");
  const predictions = labelled.map((r) => ({ r, p: predictController(r.text) }));

  it("preserves the frozen artifact identity, dimensions, labels and disabled tool gate", () => {
    expect(rows).toHaveLength(520);
    expect(createHash("sha256").update(readFileSync("src/lib/auraController.weights.json")).digest("hex")).toBe(report.artifactSha256);
    expect(weights.negativeGateEnabled).toBe(false);
    expect(weights.intents).toEqual(["conversation", "explain", "research", "build", "identity"]);
    const parameters = weights.inputWeights.flat().length + weights.hiddenBias.length + weights.languageWeights.flat().length + weights.languageBias.length + weights.intentWeights.flat().length + weights.intentBias.length;
    expect(parameters).toBe(66120);
  });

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
    for (const r of rows.filter((x) => /\p{Script=Devanagari}|\p{Script=Telugu}/u.test(x.text)))
      expect(predictController(r.text).intent.accepted).toBe(false);
  });
});
