import { describe, expect, it } from "vitest";
import { contextDirective, turnKind, understandTurn } from "./auraContext";
import { compressHistory } from "./memoryEngine";
import { conversationReplyLanguage } from "./replyLanguage";

const chat = (...turns: string[]) => turns.map((content, i) => ({ role: i % 2 ? "assistant" : "user", content }));

describe("conversation understanding", () => {
  it("treats a first message and a new topic as standalone", () => {
    expect(understandTurn("Explain neural networks", chat("Explain neural networks"))).toEqual({ kind: "standalone", anchor: "", distance: 0 });
    const next = understandTurn("What is the capital of Japan?", chat("Explain neural networks", "They are…", "What is the capital of Japan?"));
    expect(next.kind).toBe("standalone");
    expect(contextDirective(next)).toBe("");
  });

  it.each([
    ["Give an example", "Explain neural networks"],
    ["Why?", "Explain neural networks"],
    ["and in Python?", "How do I reverse a list in JavaScript?"],
    ["what about Java?", "How do I reverse a list in JavaScript?"],
    ["inko example ivvu", "recursion ante enti?"],
    ["enduku?", "bhoomi suryudi chuttu enduku tirugutundi?"],
    ["ఎందుకు?", "ఆకాశం నీలంగా ఎందుకు ఉంటుంది?"],
    ["ఇంకా వివరంగా చెప్పు", "కృత్రిమ మేధ అంటే ఏమిటి?"],
    ["shorter", "Write a cover letter for a data analyst job"],
  ])("ties the short follow-up %j to the earlier request", (followUp, first) => {
    const ctx = understandTurn(followUp, chat(first, "Earlier answer.", followUp));
    expect(ctx.kind).toBe("follow-up");
    expect(ctx.anchor).toBe(first);
    expect(contextDirective(ctx)).toContain(JSON.stringify(first));
  });

  it.each([
    ["Make it faster", "I want to build an AI assistant"],
    ["How much does that cost?", "Tell me about the Tesla Model 3"],
    ["daanni Telugu lo rayi", "Write a leave letter to my manager"],
    ["దీన్ని ఇంకా సులభంగా చెప్పు", "క్వాంటమ్ కంప్యూటింగ్ అంటే ఏమిటి?"],
    ["can you add tests for this", "Write a function that validates an email address"],
  ])("resolves the reference in %j to the earlier request", (followUp, first) => {
    const ctx = understandTurn(followUp, chat(first, "Earlier answer.", followUp));
    expect(ctx.kind).toBe("reference");
    expect(ctx.anchor).toBe(first);
  });

  it.each([
    ["No, I meant the backend", "I want to build an AI assistant"],
    ["That's wrong, the second train leaves at 5", "Two trains leave a station at 3 and 4. When do they meet?"],
    ["kaadu, nenu adigindi Python gurinchi", "Java lo loops ela rayali?"],
    ["అది కాదు, నేను అడిగింది హైదరాబాద్ గురించి", "విజయవాడ జనాభా ఎంత?"],
    ["I mean the paid plan, not the free one", "What does the plan include?"],
  ])("recognises the correction %j and keeps the request it corrects", (correction, first) => {
    const ctx = understandTurn(correction, chat(first, "Earlier answer.", correction));
    expect(ctx.kind).toBe("correction");
    expect(ctx.anchor).toBe(first);
    expect(contextDirective(ctx)).toMatch(/corrects or redirects/);
  });

  it("follows a chain of follow-ups back to the request that started it", () => {
    const history = chat("I want to build an AI assistant", "Here is how…", "Make it faster", "Use caching…", "No, I meant the backend", "For the backend…", "why?");
    const ctx = understandTurn("why?", history);
    expect(ctx).toMatchObject({ kind: "follow-up", anchor: "I want to build an AI assistant", distance: 3 });
  });

  it("anchors to the newest standalone request after a topic change", () => {
    const history = chat("Explain neural networks", "…", "What is the tallest mountain in India?", "Kangchenjunga…", "How tall is it?");
    expect(understandTurn("How tall is it?", history).anchor).toBe("What is the tallest mountain in India?");
  });

  it("does not mistake short standalone questions or long messages for follow-ups", () => {
    expect(turnKind("Capital of France?", true)).toBe("standalone");
    expect(turnKind("Best laptops under 50000?", true)).toBe("standalone");
    expect(turnKind("No sugar diet plan for a week with Indian vegetarian meals, three meals a day and two snacks, and please include a shopping list with approximate quantities for one person so that I can buy everything on Sunday itself", true)).toBe("standalone");
    expect(turnKind("Why?", false)).toBe("standalone");
  });

  it("bounds the anchor and never reads assistant text or invents an earlier request", () => {
    const long = "Explain " + "very ".repeat(200) + "long topic";
    expect(understandTurn("why?", chat(long, "…", "why?")).anchor.length).toBeLessThanOrEqual(280);
    expect(understandTurn("why?", [{ role: "assistant", content: "I said something" }, { role: "user", content: "why?" }])).toEqual({ kind: "standalone", anchor: "", distance: 0 });
  });

  it("keeps the conversation language on a neutral follow-up and switches when the user does", () => {
    expect(conversationReplyLanguage("why?", ["ఆకాశం నీలంగా ఎందుకు ఉంటుంది?"])).toMatch(/Telugu script/);
    expect(conversationReplyLanguage("ok", ["nenu python nerchukovali anukuntunna, ela start cheyali?"])).toMatch(/Tanglish/);
    expect(conversationReplyLanguage("Explain it again in simple words please", ["ఆకాశం నీలంగా ఎందుకు ఉంటుంది?"])).not.toMatch(/Telugu script/);
  });
});

describe("long conversations", () => {
  it("keeps the original requirement and later corrections when older turns are compressed", () => {
    const messages = [
      { role: "user", content: "Build me a study plan. Constraint: I can only study after 9 pm and never on Sundays." },
      { role: "assistant", content: "Sure." },
      ...Array.from({ length: 30 }, (_, i) => [{ role: "user", content: `Question ${i} about chapter ${i}` }, { role: "assistant", content: `Answer ${i} ` + "detail ".repeat(60) }]).flat(),
      { role: "user", content: "Correction: Saturdays are also off now." },
      { role: "assistant", content: "Noted." },
      ...Array.from({ length: 9 }, (_, i) => [{ role: "user", content: `Later question ${i}` }, { role: "assistant", content: `Later answer ${i}` }]).flat(),
    ];
    const { recent, digest } = compressHistory(messages);
    expect(recent).toHaveLength(16);
    expect(digest).toContain("never on Sundays");
    expect(digest).toContain("Saturdays are also off");
    expect(digest.length).toBeLessThanOrEqual(8000);
    // Assistant text in the digest is clipped so old answers cannot crowd out the user's constraints.
    expect(digest).not.toContain("detail ".repeat(30));
  });
});
