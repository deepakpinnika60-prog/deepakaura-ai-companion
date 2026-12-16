import { afterEach, describe, expect, it, vi } from "vitest";
import { streamChatResponse } from "./chatStream.server";
import { assessReasoning } from "./auraReasoning";
import type { FleetMsg } from "./auraFleet.server";

type Call = { messages: FleetMsg[]; effort?: string; level?: number; thinking?: boolean; task?: string };
const mocks = vi.hoisted(() => ({
  /** One scripted reply per generation call, in order; the last one repeats. */
  replies: [] as string[],
  calls: [] as Call[],
  reviewUnavailable: false,
  correction: "",
  review: vi.fn(),
}));
vi.mock("./auraFleet.server", () => ({
  classifyTask: () => "general",
  fleetMashup: async () => [],
  fleetStream: async function* (opts: Call) {
    const index = mocks.calls.length;
    mocks.calls.push(opts);
    const reply = mocks.replies[Math.min(index, mocks.replies.length - 1)] ?? "";
    for (let i = 0; i < reply.length; i += 9) yield reply.slice(i, i + 9);
  },
}));
vi.mock("./auraCognition.server", async (importOriginal) => {
  const original = await importOriginal<typeof import("./auraCognition.server")>();
  return {
    ...original,
    verify: async (opts: { draft: string; issues: string[] }) => {
      mocks.review(opts);
      return { answer: mocks.correction || opts.draft, corrected: !!mocks.correction, review: mocks.reviewUnavailable ? "unavailable" : mocks.correction ? "revised" : "approved" };
    },
  };
});
afterEach(() => { mocks.replies = []; mocks.calls = []; mocks.reviewUnavailable = false; mocks.correction = ""; mocks.review.mockClear(); });

const TELUGU = "Telugu (Telugu script)";
const teluguAnswer = "ఆకాశం నీలంగా కనిపించడానికి కారణం సూర్యకాంతి వాతావరణంలోని అణువులను తాకి చెదరడం. నీలి రంగు కాంతి తరంగదైర్ఘ్యం తక్కువ కాబట్టి అది ఎక్కువగా చెదురుతుంది.";
const englishAnswer = "The sky looks blue because sunlight is scattered by molecules in the atmosphere, and blue light, having a shorter wavelength, is scattered the most of all colours.";

const run = async (opts: { messages: FleetMsg[]; task?: "general" | "reasoning" | "telugu"; expectedLanguage?: string; correction?: boolean; anchor?: string; thinking?: boolean; context?: { kind: "correction" | "follow-up" | "reference"; anchor: string } }) => {
  const question = String(opts.messages.at(-1)?.content);
  const task = opts.task ?? "general";
  const reasoning = assessReasoning({ query: question, task, ...(opts.thinking ? { thinking: true } : {}), ...(opts.context ? { context: opts.context } : {}) });
  const text = await streamChatResponse({
    messages: opts.messages as never, sources: [], maxTokens: reasoning.maxTokens, tier: "lite", task, reasoning, thinking: opts.thinking === true,
    turn: { ...(opts.expectedLanguage ? { expectedLanguage: opts.expectedLanguage } : {}), ...(opts.correction ? { correction: true } : {}), ...(opts.anchor ? { anchor: opts.anchor } : {}) },
    signal: new AbortController().signal, fallback: async () => "fallback",
  }).text();
  const events = text.trim().split("\n").map(line => JSON.parse(line) as { type: string; text?: string; outcome?: string; candidates?: number });
  return { reasoning, events, shown: events.filter(e => e.type === "delta").map(e => e.text).join(""), done: events.some(e => e.type === "done") };
};

describe("adaptive reasoning in the live reply path", () => {
  it("streams a simple question live with low effort, one provider call and no review", async () => {
    mocks.replies = ["Paris is the capital of France."];
    const { reasoning, shown, done } = await run({ messages: [{ role: "user", content: "What is the capital of France?" }] });
    expect(reasoning.level).toBe(1);
    expect(shown).toBe("Paris is the capital of France.");
    expect(done).toBe(true);
    expect(mocks.calls).toHaveLength(1);
    expect(mocks.calls[0]).toMatchObject({ effort: "low", level: 1 });
    expect(mocks.review).not.toHaveBeenCalled();
  });

  it("solves a hard quantitative problem on two independent paths without the Think switch, and skips the critic when they agree", async () => {
    mocks.replies = ["1. Net gain is 1 foot a day.\n2. After day 7 it is at 7 feet.\n3. On day 8 it climbs 3 feet and reaches 10.\n\n**8**"];
    const { reasoning, events, shown } = await run({ messages: [{ role: "user", content: "A snail climbs 3 feet up a 10 foot wall each day and slips back 2 feet each night. On which day does it reach the top?" }] });
    expect(reasoning).toMatchObject({ level: 3, deliberate: true });
    expect(events.find(e => e.type === "deliberation")).toMatchObject({ outcome: "consensus", candidates: 2 });
    expect(mocks.calls).toHaveLength(2);
    expect(mocks.calls.every(c => c.thinking === true && c.level === 3)).toBe(true);
    expect(mocks.review).not.toHaveBeenCalled();
    expect(shown).toContain("**8**");
  });

  it("re-checks the steps and repairs when the two paths disagree, within a bounded number of calls", async () => {
    mocks.replies = ["1. Net 1 foot a day.\n2. So 10 days.\n\n**10**", "1. Net 1 foot a day.\n2. Day 8 reaches the top.\n\n**8**", '{"steps":[{"index":1,"ok":true,"reason":""},{"index":2,"ok":false,"reason":"ignores the last climb"}]}', '{"steps":[{"index":1,"ok":true,"reason":""},{"index":2,"ok":true,"reason":""}]}', "unused"];
    const { events, shown } = await run({ messages: [{ role: "user", content: "A snail climbs 3 feet up a 10 foot wall each day and slips back 2 feet each night. On which day does it reach the top?" }] });
    expect(events.find(e => e.type === "deliberation")).toMatchObject({ outcome: "process-verified" });
    expect(shown).toContain("**8**");
    expect(mocks.calls.length).toBeLessThanOrEqual(5);
  });

  it("holds a high-assurance answer until it has been reviewed, and shows the reviewer's correction", async () => {
    mocks.replies = ["You can take 8 tablets a day."];
    mocks.correction = "The usual adult limit is 4 g a day, which is 6 tablets of 650 mg; check the label and ask a pharmacist if you drink alcohol.";
    const { reasoning, shown } = await run({ messages: [{ role: "user", content: "How many paracetamol 650 tablets can I take in a day?" }] });
    expect(reasoning).toMatchObject({ level: 4, buffer: true, review: "critic" });
    expect(mocks.calls[0]).toMatchObject({ effort: "high", level: 4 });
    expect(mocks.review).toHaveBeenCalledOnce();
    expect(shown).toBe(mocks.correction);
    expect(shown).not.toContain("8 tablets");
  });

  it("says so honestly when a high-assurance answer could not be double-checked", async () => {
    mocks.replies = ["The usual adult limit is 4 g a day, so at most 6 tablets of 650 mg."];
    mocks.reviewUnavailable = true;
    const { shown, done } = await run({ messages: [{ role: "user", content: "How many paracetamol 650 tablets can I take in a day?" }] });
    expect(shown).toContain("at most 6 tablets");
    expect(shown).toContain("couldn't double-check this answer independently");
    expect(done).toBe(true);
  });

  it("tries once more with high effort when a careful turn's first draft is only a fragment", async () => {
    mocks.replies = ["It depends.", "The usual adult limit is 4 g a day, so at most 6 tablets of 650 mg."];
    const { shown, events } = await run({ messages: [{ role: "user", content: "How many paracetamol 650 tablets can I take in a day?" }] });
    expect(mocks.calls).toHaveLength(2);
    expect(mocks.calls[1]).toMatchObject({ effort: "high" });
    expect(String(mocks.calls[1]?.messages[1]?.content)).toContain("previous attempt was incomplete");
    expect(events.some(e => e.type === "status" && e.text === "Working through it again…")).toBe(true);
    expect(shown).toContain("at most 6 tablets");
    expect(shown).not.toContain("It depends.");
  });

  it("repairs through the deliberation engine when neither path states a result, without unbounded calls", async () => {
    mocks.replies = ["It depends on how you look at the problem and the details involved.", "It depends on how you look at the problem and the details involved.", "not json", "not json", "Each machine makes one widget in 5 minutes, so 100 machines make 100 widgets in **5 minutes**."];
    const { shown, done } = await run({ messages: [{ role: "user", content: "If it takes 5 machines 5 minutes to make 5 widgets, how long would 100 machines take to make 100 widgets?" }] });
    expect(mocks.calls.length).toBeLessThanOrEqual(6);
    expect(shown).toContain("5 minutes");
    expect(done).toBe(true);
  });
});

describe("conversation and language quality in the live reply path", () => {
  const history = [{ role: "user", content: "ఆకాశం నీలంగా ఎందుకు ఉంటుంది?" }, { role: "assistant", content: "కాంతి చెదరడం వల్ల." }, { role: "user", content: "why?" }];

  it("regenerates once when a Telugu conversation is answered in English, and shows only the Telugu reply", async () => {
    mocks.replies = [englishAnswer, teluguAnswer];
    const { shown, events, done } = await run({ messages: history, task: "telugu", expectedLanguage: TELUGU });
    expect(shown).toBe(teluguAnswer);
    expect(shown).not.toContain("The sky");
    expect(mocks.calls).toHaveLength(2);
    expect(JSON.stringify(mocks.calls[1]?.messages)).toContain("LANGUAGE CORRECTION");
    expect(events.some(e => e.type === "status" && e.text === "Matching your language…")).toBe(true);
    expect(done).toBe(true);
  });

  it("streams a correct-language reply in order with nothing lost or repeated", async () => {
    mocks.replies = [teluguAnswer];
    const { shown } = await run({ messages: history, task: "telugu", expectedLanguage: TELUGU });
    expect(shown).toBe(teluguAnswer);
    expect(mocks.calls).toHaveLength(1);
  });

  it("does not enforce a language over an explicit translation request", async () => {
    mocks.replies = [englishAnswer];
    const { shown } = await run({ messages: [{ role: "user", content: "ఈ వాక్యాన్ని ఇంగ్లీష్ లోకి అనువదించు: ఆకాశం నీలంగా ఉంటుంది" }], task: "telugu", expectedLanguage: TELUGU });
    expect(shown).toBe(englishAnswer);
    expect(mocks.calls).toHaveLength(1);
  });

  it("sends a reply that repeats the corrected answer to review instead of showing it again", async () => {
    const previous = "To make the assistant faster, cache the model responses on the client and reduce the size of the prompt that is sent with each request to the server.";
    mocks.replies = [previous];
    mocks.correction = "For the backend: put a queue in front of the model workers, pool database connections and stream tokens as they arrive.";
    const messages = [{ role: "user", content: "How do I improve the latency of my AI assistant under 300 ms for 1000 users, step by step?" }, { role: "assistant", content: previous }, { role: "user", content: "No, I meant the backend" }];
    const anchor = String(messages[0]?.content);
    const { shown, reasoning } = await run({ messages, task: "reasoning", correction: true, anchor, context: { kind: "correction", anchor } });
    expect(reasoning.level).toBeGreaterThanOrEqual(3);
    expect(mocks.review).toHaveBeenCalledOnce();
    expect(JSON.stringify(mocks.review.mock.calls[0]?.[0])).toContain("repeats it");
    expect(shown).toBe(mocks.correction);
  });
});
