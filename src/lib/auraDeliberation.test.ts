import { describe, expect, it } from "vitest";
import { allocateCompute, finalAnswerKey, parseStepVerdicts, scoreSteps, selectCandidate, voteConsensus } from "./auraDeliberation";
import { deliberate } from "./auraDeliberation.server";

describe("compute allocation", () => {
  it("keeps one pass outside deep thinking", () => expect(allocateCompute("12*7+3, then divide by 5", { thinking: false, task: "reasoning" }).candidates).toBe(1));
  it("spends more paths on multi-step quantitative problems", () =>
    expect(allocateCompute("A train leaves at 9:15 at 80 km/h, another at 10:05 at 100 km/h; if the gap is 240 km, when do they meet, and what if speeds drop 10%?", { thinking: true, task: "reasoning" }).candidates).toBe(3));
  it("is language neutral (Telugu numbers count)", () =>
    expect(allocateCompute("ఒక దుకాణంలో 120 పండ్లు ఉన్నాయి, 35% అమ్మారు, తర్వాత 18 వచ్చాయి, మిగతావి ఎన్ని?", { thinking: true, task: "reasoning" }).candidates).toBeGreaterThan(1));
});

describe("self-consistency", () => {
  it("normalizes numeric final answers", () => expect(finalAnswerKey("steps...\n**Answer: 1,200.0**")).toBe("1200"));
  it("returns null when nothing is stated", () => expect(finalAnswerKey("I am not sure.")).toBeNull());
  it("finds a majority", () => expect(voteConsensus(["**42**", "so **42**", "**41**"])).toMatchObject({ key: "42", agreement: 2 / 3, winners: [0, 1] }));
  it("treats ties as no consensus", () => expect(voteConsensus(["**1**", "**2**"]).agreement).toBe(0));
});

describe("process verification", () => {
  it("rejects malformed verifier output as unchecked, never a pass", () => {
    expect(parseStepVerdicts("looks fine")).toBeNull();
    expect(scoreSteps(null)).toMatchObject({ checked: false, score: 0 });
  });
  it("finds the first failing step", () => {
    const s = scoreSteps(parseStepVerdicts('{"steps":[{"index":2,"ok":false,"reason":"7*8 is 56"},{"index":1,"ok":true}]}'));
    expect(s.score).toBe(0.5); expect(s.firstFailure?.index).toBe(2);
  });
  it("needs repair when the consensus winner has a failed step", () =>
    expect(selectCandidate({ key: "5", support: 2, total: 3, agreement: 2 / 3, winners: [0, 1] }, [{ score: 0.5, checked: true }, { score: 0.8, checked: true }, { score: 1, checked: true }]).outcome).toBe("needs-repair"));
  it("falls back to a fully verified path without consensus", () =>
    expect(selectCandidate({ key: null, support: 1, total: 2, agreement: 0, winners: [] }, [{ score: 0.5, checked: true }, { score: 1, checked: true }])).toEqual({ index: 1, outcome: "process-verified" }));
});

describe("deliberation loop", () => {
  const fake = (replies: Record<string, string>) => async function* (o: { messages: { role: string; content: unknown }[] }) {
    const sys = String(o.messages[0]?.content ?? "");
    const key = Object.keys(replies).find(k => sys.includes(k)) ?? "";
    yield replies[key] ?? "";
  };
  const q = "A shop has 120 apples, sells 35%, then receives 18 more, and gives away 10. How many are left?";
  it("returns consensus when paths agree and steps verify", async () => {
    const r = await deliberate({ question: q, messages: [{ role: "user", content: q }], task: "reasoning", maxTokens: 500, signal: new AbortController().signal,
      stream: fake({ "SOLUTION STRATEGY": "1. 120*0.65=78\n2. 78+18-10=86\n**86**", "process verifier": '{"steps":[{"index":1,"ok":true},{"index":2,"ok":true},{"index":3,"ok":true}]}' }) });
    expect(r.outcome).toBe("consensus"); expect(r.answer).toContain("86");
  });
  it("backtracks and repairs when a step fails", async () => {
    const r = await deliberate({ question: q, messages: [{ role: "user", content: q }], task: "reasoning", maxTokens: 500, signal: new AbortController().signal,
      stream: fake({ "SOLUTION STRATEGY": "1. 120*0.65=80\n2. 80+18-10=88\n**88**", "process verifier": '{"steps":[{"index":1,"ok":false,"reason":"120*0.65 is 78"}]}', "Keep the verified steps": "1. 120*0.65=78\n2. 78+18-10=86\n**86**" }) });
    expect(r.outcome).toBe("repaired"); expect(r.answer).toContain("**86**");
  });
  it("propagates cancellation", async () => {
    const c = new AbortController(); c.abort(new Error("Stopped"));
    await expect(deliberate({ question: q, messages: [], task: "reasoning", maxTokens: 10, signal: c.signal, stream: fake({}) })).rejects.toThrow();
  });
});
