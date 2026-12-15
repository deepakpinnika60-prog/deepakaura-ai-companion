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
    const d = buildTrainingDataset(rows, "v1", 0);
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


describe("offline export safety", () => {
  it("keeps preference pairs in the same held-out partition as their prompt", () => {
    const rows: LearningRow[] = [
      { prompt: "Explain a general concept", answer: "Useful reply", rating: "up", status: "approved" },
      { prompt: "explain  a general concept", answer: "Wrong reply", rating: "down", status: "approved" },
    ];
    const out = buildTrainingDataset(rows, "test", 100);
    expect(out.sftTrain).toEqual([]); expect(out.preferencePairs).toEqual([]);
    expect(out.preferencePairsHeldOut).toHaveLength(1); expect(out.sftHeldOut).toHaveLength(1);
  });
  it("redacts approved records again before export", () => {
    const out = buildTrainingDataset([{ prompt: "My email is person@example.org", answer: "Contact person@example.org", rating: "up", status: "approved" }], "test", 0);
    expect(JSON.stringify(out)).not.toContain("person@example.org");
    expect(JSON.stringify(out)).toContain("[email]");
  });
  it("rejects invalid partition parameters and private passage markers", () => {
    expect(() => buildTrainingDataset([], "test", -1)).toThrow();
    expect(eligibleExample({ prompt: "CLIENT-SUPPLIED DOCUMENT PASSAGES", answer: "A private answer" })).toBe(false);
  });
  it("exports only examples whose consent is still active", async () => {
    const { consentedRows } = await import("./auraLearning");
    const rows = [{ id: 1, consent_id: "c1" }, { id: 2, consent_id: "revoked" }, { id: 3, consent_id: null }, { id: 4 }];
    expect(consentedRows(rows, ["c1"]).map(r => r.id)).toEqual([1]);
    expect(consentedRows(rows, [])).toEqual([]);
  });
});
