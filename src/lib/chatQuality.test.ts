import { describe, expect, it, vi } from "vitest";
import {
  responseDepth,
  agentPlan,
  needsPanel,
  checkMath,
  checkMathAnswer,
  suggestedFollowups,
} from "./chatQuality";
import { rankSources, researchChat } from "./chatAgent.server";
import { memoryGraph, recallMemoryGraph, safeMemory } from "./memoryGraph";
import { appendRevision, mergeArtifactRevisions } from "./artifactVersions";
import { checkCode } from "./auraCognition.server";
import { safeMath } from "./auraBrain";
import { replyLanguage } from "./replyLanguage";

describe("unified quality foundations", () => {
  it("adapts reply depth without imposing a universal word cap", () => {
    expect(responseDepth("Brief answer: what is DNS?")).toBe("brief");
    expect(responseDepth("Explain the architecture in full detail")).toBe("complete");
    expect(responseDepth("What is DNS?")).toBe("balanced");
  });
  it("selects a bounded plan and keeps private contexts away from web stages", () => {
    expect(agentPlan("analyze file", { data: true, privateContext: true, research: true })).toEqual(
      ["understand", "python", "verify", "synthesize"],
    );
    expect(
      agentPlan("project question", { data: false, privateContext: true, research: true }),
    ).toEqual(["understand", "documents", "verify", "synthesize"]);
  });
  it("keeps native scripts separate from Roman Telugu", () => {
    expect(replyLanguage("ఇది ఎలా పనిచేస్తుంది?")).toBe("Telugu (Telugu script)");
    expect(replyLanguage("idi ela pani chestundi")).toContain("Tanglish");
    expect(replyLanguage("Explain this in English")).toContain("English");
    expect(replyLanguage("Explain in Telugu how this works")).toBe("Telugu (Telugu script)");
  });
  it("honors language requests expressed in Telugu and Tanglish", () => {
    expect(replyLanguage("దీన్ని ఇంగ్లీష్ లో చెప్పు")).toBe("English");
    expect(replyLanguage("english lo cheppu idi ela panichestundi")).toBe("English");
    expect(replyLanguage("telugu lo cheppu budget ela divide cheyali")).toBe(
      "Telugu (Telugu script)",
    );
  });
  it("uses multi-agent review only for explicit Think complex reasoning", () => {
    expect(needsPanel("Compare architectural tradeoffs", "reasoning", true)).toBe(true);
    expect(needsPanel("Compare architectural tradeoffs", "reasoning", false)).toBe(false);
    expect(needsPanel("build an app", "code", true)).toBe(false);
  });
  it("starts two deep-search queries before awaiting either, then ranks sources", async () => {
    const releases: Array<() => void> = [],
      calls: string[] = [];
    const job = researchChat(
      {
        query: "solar energy evidence",
        tier: "lite",
        deep: true,
        signal: new AbortController().signal,
        status: () => {},
      },
      {
        search: async (q) => {
          calls.push(q);
          await new Promise<void>((resolve) => releases.push(resolve));
          return [
            {
              title: "Solar evidence",
              url: `https://example.org/${calls.length}`,
              snippet: "energy",
            },
          ];
        },
        evaluate: async () => '{"search":null,"gaps":[]}',
      },
    );
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    releases.forEach((release) => release());
    expect((await job).length).toBeGreaterThan(0);
  });
  it("filters unsafe sources and ranks explicit primary institutions", () => {
    const bad = { title: "Solar", url: "javascript:alert(1)", snippet: "energy" };
    const primary = {
      title: "Solar energy",
      url: "https://energy.gov/study",
      snippet: "solar evidence",
    };
    expect(
      rankSources([bad, { ...primary, url: "https://blog.test/solar" }, primary], "solar energy")[0]
        ?.url,
    ).toBe(primary.url);
    expect(rankSources([bad], "solar")).toEqual([]);
  });
  it("checks maths with a proven parser and rejects secret-like expressions", () => {
    expect(safeMath("8+8")).toBe(16);
    expect(safeMath("2^3^2")).toBe(512);
    expect(safeMath("process.env.SECRET")).toBeNull();
    expect(checkMath("8 + 8 = 17")).toEqual(["8 + 8 = 16, not 17"]);
    expect(checkMath("8 + 8 = 16")).toEqual([]);
  });
  it.each([
    { question: "12*3", good: "36", bad: "45" },
    { question: "(9-12)/2", good: "-1.5", bad: "1.5" },
    { question: "0.1+0.2", good: "0.3", bad: "0.4" },
    { question: "2^3^2", good: "**512**", bad: "**64**" },
  ])("checks bare numerical replies without requiring an equals sign: $question", (row) => {
    expect(checkMathAnswer(row.question, row.good)).toEqual([]);
    expect(checkMathAnswer(row.question, row.bad).length).toBeGreaterThan(0);
  });
  it.each([
    "When I was six, my sister was half my age",
    "Show code to calculate 12*3",
    "Which release was published in 2026?",
  ])("does not pretend numeric matching verifies arbitrary prose: %s", (question) => {
    expect(checkMathAnswer(question, "42")).toEqual([]);
  });
  it("parses HTML script syntax before opening a preview", () => {
    expect(
      checkCode("```html calculator.html\n<html><script>const x = ;</script></html>\n```"),
    ).toContain("invalid JavaScript syntax in HTML script");
    expect(
      checkCode("```html calculator.html\n<html><script>const x = 8+8;</script></html>\n```"),
    ).toEqual([]);
  });
  it("creates follow-ups in the current language", () => {
    expect(suggestedFollowups("Explain the reasoning for this decision", "reasoning")).toContain(
      "Check the key assumptions",
    );
    expect(suggestedFollowups("ఈ నిర్ణయానికి కారణాలు వివరంగా చెప్పు", "reasoning")).toContain(
      "ప్రధాన ఊహలను తనిఖీ చేయి",
    );
  });
  it("recalls explicit related project facts without inventing links", () => {
    const one = "[project] [relation: AURA | uses | React] AURA uses React";
    const two = "[decision] [relation: React | uses | TypeScript] React uses TypeScript";
    expect(memoryGraph([one, two, "[identity] My name is Mira"])).toHaveLength(2);
    expect(recallMemoryGraph([one, two], "AURA", 2)).toEqual([one, two]);
    expect(safeMemory("My API key is sk-privatecredential123")).toBe(false);
  });
  it("keeps artifact revisions and does not add duplicate snapshots", () => {
    const original = { id: "a", name: "calculator.html", language: "html", content: "original" };
    const latest = mergeArtifactRevisions([original], [{ ...original, content: "updated" }]);
    expect(latest[0]?.revisions?.map((r) => r.content)).toEqual(["original", "updated"]);
    expect(appendRevision([{ content: "a", createdAt: 1 }], "a", 2)).toHaveLength(1);
  });
});
