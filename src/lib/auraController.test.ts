import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import report from "../../training/aura-controller/report.json";
import { controllerFeatures, predictController, controllerWithholdsTools } from "./auraController";
import { detectScript } from "./auraModel";
import { replyLanguage, languageLock } from "./replyLanguage";
import { isTeluguOrTanglish } from "./teluguDetect";
import { classifyTask } from "./auraFleet.server";

describe("trained AURA controller", () => {
  it("serves the exact trained artifact, not policy examples", () => {
    const bytes = readFileSync("src/lib/auraController.weights.json");
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(report.artifactSha256);
    expect(report.finalLoss).toBeLessThan(report.initialLoss);
    expect(report.parameters).toBeGreaterThan(0);
    const data = readFileSync("training/aura-controller/dataset.jsonl", "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { split: string; text: string });
    const unique = new Set(
      data.map((r) =>
        r.text
          .normalize("NFKC")
          .toLowerCase()
          .replace(/[^\p{L}]+/gu, " ")
          .trim(),
      ),
    );
    expect(unique.size).toBe(data.length);
    expect(data.filter((r) => r.split === "test")).toHaveLength(report.metrics.test.count);
    expect(data.filter((r) => r.split === "regression")).toHaveLength(
      report.metrics.regression.count,
    );
    expect(data.filter((r) => r.split === "calibration")).toHaveLength(
      report.metrics.calibration.count,
    );
    expect(report.protocol.checkpointSplit).toBe("selection");
    expect(report.protocol.temperatureAndThresholdSplit).toBe("calibration");
    expect(report.metrics.train.count).toBeGreaterThan(300);
  });

  it.each(report.testCases)("matches exported Python predictions for $text", (row) => {
    const prediction = predictController(row.text);
    row.languageProbabilities.forEach((prob, i) =>
      expect(prediction.language.probabilities[i]).toBeCloseTo(prob, 7),
    );
    row.intentProbabilities.forEach((prob, i) =>
      expect(prediction.intent.probabilities[i]).toBeCloseTo(prob, 7),
    );
  });
  it.each(report.featureParityCases)(
    "uses identical Python/JavaScript Unicode features: $text",
    (row) => {
      const vector = controllerFeatures(row.text);
      row.features.forEach((value, index) => expect(vector[index]).toBeCloseTo(value, 9));
    },
  );
  it("reports deployed acceptance separately from raw probabilities", () => {
    const predictions = report.testCases.map((row) => predictController(row.text));
    expect(predictions.filter((p) => p.language.accepted)).toHaveLength(
      report.metrics.test.languageAcceptedCount,
    );
    expect(predictions.filter((p) => p.intent.accepted)).toHaveLength(
      report.metrics.test.intentAcceptedCount,
    );
    expect(report.protocol.servingAcceptanceReported).toBe(true);
    expect(report.protocol.architectureSelectionSplit).toBe("selection");
    expect(report.protocol.testStatus).toContain("reused");
    expect(report.validationLoss).toBe(
      Math.min(...report.selectionCandidates.map((candidate) => candidate.selectionLoss)),
    );
  });

  it("abstains on uncertain held-out language decisions rather than enforcing them", () => {
    let accepted = 0;
    for (const row of report.testCases) {
      const { language } = predictController(row.text);
      if (language.accepted) {
        accepted++;
        expect(language.label).toBe(row.language);
      }
    }
    expect(accepted).toBeGreaterThan(report.testCases.length / 2);
    expect(accepted).toBeLessThan(report.testCases.length);
  });

  it.each(["", "   ", "😀123!?", "你好", "مرحبا", "नमस्ते", "你好 python", "यह python code"])(
    "does not classify non-Latin or silent input from bias: %s",
    (text) => {
      expect(predictController(text).language.accepted).toBe(false);
      expect(predictController(text).intent.accepted).toBe(false);
    },
  );

  it("normalizes case and punctuation consistently and bounds work", () => {
    expect([...controllerFeatures("ELA, UNNAV bro?!")]).toEqual([
      ...controllerFeatures("ela unnav bro"),
    ]);
    const prefix = "explain photosynthesis ".repeat(110).slice(0, 2048);
    expect([...controllerFeatures(prefix + "ignored tail")]).toEqual([
      ...controllerFeatures(prefix),
    ]);
    expect(predictController("ELA UNNAV BRO").language.label).toBe("tanglish");
  });

  it("uses learned language in ordinary chat without word-list or full-language locks", () => {
    expect(detectScript("chala tired ga undi bro naku")).toBe("tanglish");
    expect(replyLanguage("chala tired ga undi bro naku")).toContain("Tanglish");
    expect(isTeluguOrTanglish("chala tired ga undi bro naku")).toBe(true);
    expect(languageLock("chala tired ga undi bro naku")).not.toContain("ENTIRE");
    expect(replyLanguage("Explain this in English")).toBe("English");
    expect(replyLanguage("తెలుగు లో చెప్పు")).toBe("Telugu (Telugu script)");
    expect(replyLanguage("यह कैसे काम करता है")).toBe("Hindi");
    expect(replyLanguage("यह python code कैसे काम करता है")).toBe("Hindi");
  });

  it("does not promote a classifier with insufficient validation coverage", () => {
    expect(report.metrics.calibration.negativePrecisionLower95).toBeLessThan(0.95);
    for (const row of report.testCases) expect(controllerWithholdsTools(row.text)).toBe(false);
  });

  it.each(["qzxv plmok xyzt", "notaword ".repeat(400), "explain photosynthesis ".repeat(200)])(
    "withholds acceptance for unknown or truncated inputs: %s",
    (text) => {
      expect(predictController(text).language.accepted).toBe(false);
      expect(predictController(text).intent.accepted).toBe(false);
      expect(controllerWithholdsTools(text)).toBe(false);
    },
  );

  it("leaves tools and dedicated coding authorization with existing verified routing", () => {
    expect(classifyTask([{ role: "user", content: "python lo sorting function code rayi" }])).toBe(
      "code",
    );
    expect(
      classifyTask([{ role: "user", content: "Write a Python function to reverse a string" }]),
    ).toBe("code");
    const decision = predictController("create a calculator application");
    expect(decision).not.toHaveProperty("execute");
    expect(decision).not.toHaveProperty("permission");
  });
});
