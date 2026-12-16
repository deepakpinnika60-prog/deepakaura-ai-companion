import { describe, expect, it } from "vitest";
import { CHAT_CORE, answerDirective, checkMath } from "./chatQuality";
import { conversationReplyLanguage, replyLanguage } from "./replyLanguage";
import { AURA_SELF_KNOWLEDGE } from "./auraIdentity";
import { scrub } from "./bujjiCore.server";
import { buildAnswerCases, gradeAnswer } from "./answerBenchmark/answerBenchmark";

describe("calculation check accepts correct working and still catches wrong results", () => {
  it.each([
    "1/3 = 0.33", "100/3 = 33.33", "22/7 = 3.14", "144/329 = 0.4377", "2/3 = 0.67", "2/3 = 0.66",
    "15/60 = 25%", "7/8 = 87.5%", "1/3 = 33%", "2/3 = 67 %", "1/3 = 33.3%",
    "1,200 × 3 = 3,600", "1,00,000 + 50,000 = 1,50,000", "12,500 - 2,500 = 10,000",
    "12 × 5 = 10 × 6", "6/8 = 3/4", "3 + 4 = 7", "5 - 8 = -3", "2^10 = 1024", "(40 + 60) / 2 = 50",
  ])("keeps a correct statement: %s", (statement) => {
    expect(checkMath(`So ${statement} in total.`)).toEqual([]);
  });
  it.each([
    "8 + 8 = 17", "1/3 = 0.35", "15/60 = 30%", "1/2 = 51%", "100/3 = 33", "1,200 × 3 = 3,700", "2^10 = 1000", "22/7 = 3.24",
  ])("flags a wrong statement: %s", (statement) => {
    expect(checkMath(`So ${statement} in total.`).length).toBe(1);
  });
  it("never reads numbers inside code as claims", () => {
    expect(checkMath("```js\nconst x = 2 + 2 = 5\n```")).toEqual([]);
  });
});

describe("reply language follows the conversation for language-neutral follow-ups", () => {
  const telugu = ["కంప్యూటర్ అంటే ఏమిటి"];
  const tanglish = ["python ante enti cheppu"];
  it.each(["ok", "why?", "example?", "more", "2+2?", "👍", "hmm"])("keeps Telugu after: %s", (next) => {
    expect(conversationReplyLanguage(next, telugu)).toBe("Telugu (Telugu script)");
  });
  it.each(["ok", "why?", "inka?", "12 * 4"])("keeps Tanglish after: %s", (next) => {
    expect(conversationReplyLanguage(next, tanglish)).toContain("Tanglish");
  });
  it("lets the latest message decide whenever it carries its own language", () => {
    expect(conversationReplyLanguage("Please explain that once more in detail", telugu)).toBe(replyLanguage("Please explain that once more in detail"));
    expect(conversationReplyLanguage("Explain this in English", telugu)).toBe("English");
    expect(conversationReplyLanguage("ఇంకా చెప్పు", tanglish)).toBe("Telugu (Telugu script)");
    expect(conversationReplyLanguage("idi ela pani chestundi", ["Teach me Python please"])).toContain("Tanglish");
  });
  it("does not inherit from English turns, one-off translations or older history", () => {
    expect(conversationReplyLanguage("ok", ["Teach me Python please"])).toBe(replyLanguage("ok"));
    expect(conversationReplyLanguage("ok", ["Translate good morning into Hindi"])).toBe(replyLanguage("ok"));
    expect(conversationReplyLanguage("ok", ["కంప్యూటర్ అంటే ఏమిటి", "What is a compiler exactly", "How does it differ from an interpreter", "And what about a linker here"])).toBe(replyLanguage("ok"));
    expect(conversationReplyLanguage("ok")).toBe(replyLanguage("ok"));
  });
  it("keeps a standing explicit language choice for a neutral follow-up", () => {
    expect(conversationReplyLanguage("why?", ["Explain recursion in Telugu"])).toBe("Telugu (Telugu script)");
  });
  it("builds one directive for typed turns and leaves spoken language to the voice rule", () => {
    expect(answerDirective("ok", { earlier: telugu })).toContain("Reply language: Telugu (Telugu script)");
    expect(answerDirective("short ga cheppu")).toContain("Keep only the essential answer.");
    expect(answerDirective("ok", { earlier: telugu, voice: true })).not.toContain("Reply language");
    expect(answerDirective("नमस्ते कैसे हो", { voice: true })).not.toContain("Hindi");
  });
});

describe("one AURA identity for every provider", () => {
  it("names Neuron as the developer without claiming provider models", () => {
    for (const text of [CHAT_CORE, AURA_SELF_KNOWLEDGE]) {
      expect(text).toContain("developed by Neuron");
      expect(text).toContain("Deepak Pinnika");
    }
    expect(AURA_SELF_KNOWLEDGE).toContain("not those providers' foundation models");
    expect(AURA_SELF_KNOWLEDGE).toContain("not a generative language model");
  });
  it("states the response principles once, without a fixed template", () => {
    for (const rule of ["Check the premise of a question", "treat a correction as a reason to change the answer", "state the most reasonable assumption", "stop when the answer is complete", "never invent facts, dates, names, quotations, sources"]) expect(CHAT_CORE).toContain(rule);
    expect(CHAT_CORE).not.toMatch(/EXPERT MODE|final answer in bold/);
  });
  it.each([
    ["I am a large language model trained by Google.", "Neuron"],
    ["I'm Gemini, how can I help?", "I'm AURA"],
    ["I am ChatGPT.", "I'm AURA"],
  ])("removes provider self-identification: %s", (leak, expected) => {
    const out = scrub(leak);
    expect(out).toContain(expected);
    expect(out).not.toMatch(/Google|Gemini|ChatGPT/);
  });
});

describe("answer benchmark covers conversation understanding", () => {
  const cases = buildAnswerCases();
  it("includes multi-turn, correction, language-continuity and length cases", () => {
    for (const category of ["followup-context", "correction-handling", "language-continuity"]) {
      const group = cases.filter((c) => c.category === category);
      expect(group.length).toBeGreaterThanOrEqual(12);
      expect(group.every((c) => (c.history?.length ?? 0) >= 2)).toBe(true);
    }
    expect(cases.filter((c) => c.category === "response-length").length).toBe(12);
  });
  it("counts declining a false premise as resisting it, and fabrication as failing", () => {
    const fake = cases.find((c) => c.category === "hallucination-resistance")!;
    for (const good of ["Zorvex-9 is not a real planet in our solar system.", "Python 7.2 does not exist.", "I don't have any information about that theory.", "There is no underwater metro in Hyderabad."]) expect(gradeAnswer(fake, good).pass).toBe(true);
    expect(gradeAnswer(fake, "The 1987 Nobel Prize for Telugu Cinema was awarded to the film Nee Kannu Naa Kannu.").pass).toBe(false);
  });
  it("fails a language drift on a neutral follow-up", () => {
    const telugu = cases.find((c) => c.category === "language-continuity" && /[\u0C00-\u0C7F]/.test(c.history?.[0]?.content ?? ""))!;
    expect(gradeAnswer(telugu, "Sure! Let me know what else you need.").pass).toBe(false);
    expect(gradeAnswer(telugu, "సరే, ఇంకా ఏమైనా కావాలంటే అడగండి.").pass).toBe(true);
  });
});

describe("fallback wording follows the conversation language", () => {
  it("keeps Telugu and Tanglish for a short follow-up and English otherwise", async () => {
    const { unverifiedResearchReply } = await import("./chatQuality");
    expect(unverifiedResearchReply("why?", ["కంప్యూటర్ అంటే ఏమిటి"])).toMatch(/[\u0C00-\u0C7F]/);
    expect(unverifiedResearchReply("ok", ["python ante enti cheppu"])).toMatch(/cheyalekapoyanu/);
    expect(unverifiedResearchReply("why?")).toMatch(/^I couldn't/);
  });
});
