import { describe, expect, it, vi, afterEach } from "vitest";
import { composeChatPrompt, contextualSearchQuery, taskSampling } from "./chatFoundations";
import { researchChat } from "./chatAgent.server";
import { detectArtifacts } from "./chatArtifacts";
import { splitRich } from "../components/RichAnswer";
import { fleetStream, resetFleetCooldowns } from "./auraFleet.server";

afterEach(() => { resetFleetCooldowns(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("five chat foundations", () => {
  it("keeps the entire reusable prefix identical when date and memory change", () => {
    const core = ["Identity", "Instructions", "File tools"];
    const prefix = composeChatPrompt(core, []);
    const first = composeChatPrompt(core, ["Date: 2026-12-02", "Memory: A"]);
    const second = composeChatPrompt(core, ["Date: 2026-12-03", "Memory: B"]);
    expect(first.slice(0, prefix.length)).toBe(prefix);
    expect(second.slice(0, prefix.length)).toBe(prefix);
    expect(first).not.toBe(second);
  });

  it("reuses speculative results, emits sources before evaluation, and stays within two searches", async () => {
    const first = { title: "First", snippet: "fact", url: "https://example.org/first" };
    const second = { title: "Second", snippet: "fact", url: "https://example.org/second" };
    const order: string[] = [];
    const search = vi.fn(async () => [second]);
    const sources = await researchChat({ query: "Tata Motors current share price", tier: "lite", signal: new AbortController().signal, status: () => {}, initialSources: Promise.resolve([first]), onSources: () => order.push("sources") }, {
      search, evaluate: async () => { order.push("evaluate"); return '{"search":"Tata Motors NSE price today"}'; },
    });
    expect(search).toHaveBeenCalledTimes(1);
    expect(order).toEqual(["sources", "evaluate", "sources", "evaluate"]);
    expect(sources).toEqual([first, second]);
  });

  it("accepts a complete 500-line app without losing any content", () => {
    const app = `<html><head><title>Calculator</title></head><body>\n${"<!-- row -->\n".repeat(500)}<script>document.body.dataset.result=8+8</script></body></html>`;
    const answer = `An app.\n\n\`\`\`html\n${app}\n\`\`\``;
    expect(splitRich(answer).find(p => p.kind === "code")?.text).toBe(`${app}\n`);
    expect(detectArtifacts(answer)[0]?.content).toBe(`${app}\n`);
  });

  it("calibrates coding and reasoning at 0.2 and creative writing at 0.7", () => {
    expect(taskSampling("code").temperature).toBe(0.2);
    expect(taskSampling("reasoning").temperature).toBe(0.2);
    expect(taskSampling("creative").temperature).toBe(0.7);
  });

  it("sends calibrated sampling to the actual fleet request without changing the token budget", async () => {
    vi.stubEnv("LITE_GEMINI_CODER_API_KEY", "test-only-coder");
    const request = vi.fn(async (_url: string, _init: RequestInit) => new Response('data: {"choices":[{"delta":{"content":"code"}}]}\n\ndata: [DONE]\n'));
    vi.stubGlobal("fetch", request);
    for await (const _ of fleetStream({ messages: [{ role: "user", content: "build a calculator" }], tier: "lite", maxTokens: 4096, signal: new AbortController().signal })) { /* drain */ }
    const payload = JSON.parse(String(request.mock.calls[0]?.[1].body)) as { temperature: number; max_tokens: number };
    expect(payload.temperature).toBe(0.2);
    expect(payload.max_tokens).toBe(4096);
  });

  it("resolves English and Telugu public-topic follow-ups", () => {
    const previous = { role: "user", content: "Tell me about Tata Motors" };
    expect(contextualSearchQuery("What is its current share price?", [previous, { role: "user", content: "What is its current share price?" }])).toBe("What is Tata Motors current share price?");
    expect(contextualSearchQuery("దాని షేర్ ప్రైస్ ఎంత?", [{ role: "user", content: "టాటా మోటార్స్ గురించి చెప్పు" }, { role: "user", content: "దాని షేర్ ప్రైస్ ఎంత?" }])).toBe("టాటా మోటార్స్ షేర్ ప్రైస్ ఎంత?");
  });

  it("never copies private topics or assistant inventions into a search", () => {
    const question = "What is its price?";
    expect(contextualSearchQuery(question, [{ role: "user", content: "Tell me about my medical file" }, { role: "assistant", content: "Tata Motors" }, { role: "user", content: question }])).toBe(question);
  });
});
import { budgetContext, budgetHistory } from "./chatFoundations";
describe("context budget", () => {
  it("keeps total dynamic context within budget and keeps short sections whole", () => {
    const out = budgetContext(["short memory", "a".repeat(30000), "b".repeat(30000)], 20000);
    expect(out.join("").length).toBeLessThan(20200);
    expect(out[0]).toBe("short memory");
  });
  it("drops repeated long lines across sections", () => {
    const line = "The user prefers Telugu answers with short examples.";
    const out = budgetContext([`x\n${line}`, `y\n${line}`]);
    expect(out.join("\n").split(line).length - 1).toBe(1);
  });
});


describe("strict shared context bounds", () => {
  it("counts trimming markers inside the limit even with many oversized sections", () => {
    for (const budget of [0, 10, 100, 1000]) {
      const out = budgetContext(Array.from({ length: 50 }, (_, i) => `${i}:` + "x".repeat(500)), budget);
      expect(out.join("").length).toBeLessThanOrEqual(budget);
    }
  });
  it("limits aggregate history while preserving the newest question", () => {
    const messages = [{ role: "user", content: "a".repeat(100) }, { role: "assistant", content: "b".repeat(100) }, { role: "user", content: "new question" }];
    const out = budgetHistory(messages, 50);
    expect(out.reduce((sum, m) => sum + m.content.length, 0)).toBe(50);
    expect(out.at(-1)?.content).toBe("new question");
  });
});
