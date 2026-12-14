import { describe, expect, it } from "vitest";
import { redactForTraining, eligibleExample, buildTrainingDataset, type LearningRow } from "./auraLearning";

describe("AURA learning data", () => {
  it("masks emails, phones, cards, OTPs, UPI ids and keys", () => {
    const out = redactForTraining("mail me at ravi@gmail.com or 9876543210, card 4111 1111 1111 1111, otp: 482913, upi ravi@ybl, key sk-abcdefghijklmnop1234");
    for (const leak of ["ravi@gmail.com", "9876543210", "4111", "482913", "ravi@ybl", "sk-abcdef"]) expect(out).not.toContain(leak);
  });
  it("rejects private document turns and empty answers", () => {
    expect(eligibleExample({ prompt: "DOCUMENT INTELLIGENCE MODE summarise", answer: "ok fine" })).toBe(false);
    expect(eligibleExample({ prompt: "hi", answer: "" })).toBe(false);
    expect(eligibleExample({ prompt: "what is gravity", answer: "A force." })).toBe(true);
  });
  it("uses only approved rows and builds preference pairs from same-prompt up/down", () => {
    const rows: LearningRow[] = [
      { prompt: "Explain gravity", answer: "Gravity pulls masses together.", rating: "up", status: "approved" },
      { prompt: "explain  gravity", answer: "Gravity is magic.", rating: "down", status: "approved" },
      { prompt: "Explain gravity", answer: "Unreviewed", rating: "up", status: "candidate" },
    ];
    const d = buildTrainingDataset(rows, "v1");
    expect(d.counts.approved).toBe(2);
    expect(d.preferencePairs).toEqual([{ prompt: "Explain gravity", chosen: "Gravity pulls masses together.", rejected: "Gravity is magic." }]);
    expect(d.counts.sftTrain + d.counts.sftHeldOut).toBe(1);
  });
});

describe("redactForTraining Indian identifiers", () => {
  it("hides Aadhaar, PAN and IFSC", () => {
    const out = redactForTraining("aadhaar 2345 6789 0123 pan ABCDE1234F ifsc SBIN0001234");
    expect(out).not.toMatch(/2345|ABCDE1234F|SBIN0001234/);
  });
});
