import { describe, expect, it } from "vitest";
import { detectArtifacts, ndjsonParser, previewDocument, privateReasoningFilter } from "./chatArtifacts";
import { validDataInput, DATA_BYTES } from "./chatData.server";
import { mergeSources, researchChat, researchNeeded, SEARCH_LIMIT } from "./chatAgent.server";
import { cooldownMs } from "./auraFleet.server";

describe("chat boundaries", () => {
  it("keeps arithmetic verification off the web research path", () => {
    expect(researchNeeded("17 books at 240 rupees with a 15 percent discount. Verify the arithmetic.", true)).toBe(false);
    expect(researchNeeded("Search current book prices", true)).toBe(true);
  });
  it("never exposes private reasoning when tags are split across tokens", () => {
    const filter = privateReasoningFilter();
    expect(filter("<thi") + filter("nk>private working</th") + filter("ink>Answer") + filter("", true)).toBe("Answer");
  });
  it("requires data files inside the owner's inputs folder", () => {
    expect(validDataInput({ name: "sales.csv", path: "alice/inputs/sales.csv" }, "alice")).toBe(true);
    expect(validDataInput({ name: "sales.csv", path: "bob/inputs/sales.csv" }, "alice")).toBe(false);
    expect(validDataInput({ name: "sales.csv", path: "alice/inputs/../sales.csv" }, "alice")).toBe(false);
    expect(DATA_BYTES).toBe(5 * 1024 * 1024);
  });
  it("limits autonomous searches to two and preserves citation ordering", async () => {
    let calls = 0;
    const source = { title: "First", snippet: "fact", url: "https://example.com/first" };
    const sources = await researchChat({ query: "Compare prices", tier: "lite", signal: new AbortController().signal, status: () => {} }, {
      search: async () => { calls++; return [source, { ...source, url: `https://example.com/${calls}` }]; }, evaluate: async () => '{"search":"current prices verified"}',
    });
    expect(SEARCH_LIMIT).toBe(2); expect(calls).toBe(2); expect(sources[0]?.url).toBe(source.url); expect(sources).toHaveLength(3);
    expect(mergeSources([source], [source])).toHaveLength(1);
  });
  it("honors rate limits and retires 404 and 410 models", () => {
    expect(cooldownMs(429, "120")).toBe(120000);
    expect(cooldownMs(404, null)).toBe(21600000);
    expect(cooldownMs(410, null)).toBe(21600000);
  });
  it("parses split events and an unterminated final record", () => {
    const types: string[] = []; const parser = ndjsonParser(e => types.push(e.type));
    parser.push('{"type":"sta'); parser.push('tus"}\n{"type":"done"}'); parser.finish();
    expect(types).toEqual(["status", "done"]);
  });
  it("does not turn small ordinary snippets into full artifacts", () => {
    expect(detectArtifacts("```python\nprint(1)\n``` ")).toHaveLength(0);
    expect(detectArtifacts("```html\n<h1>Demo</h1>\n```")[0]?.language).toBe("html");
  });
  it("places the network-blocking preview policy before supplied head content", () => {
    const doc = previewDocument('<html><head><script>fetch("https://example.com")</script></head></html>');
    expect(doc.indexOf("connect-src 'none'")).toBeLessThan(doc.indexOf("<script>"));
  });
  it("allows calculator evaluation only inside the network-blocked preview", () => {
    const doc = previewDocument('<html><head></head><body><script>document.body.textContent = eval("8+8")</script></body></html>');
    expect(doc).toContain("script-src 'unsafe-inline' 'unsafe-eval'");
    expect(doc).toContain("default-src 'none'");
    expect(doc).toContain("connect-src 'none'");
    expect(doc).toContain("form-action 'none'");
  });
  it("lets tall previews grow and scroll instead of clipping", () => {
    const doc = previewDocument('<html><head><style>body{height:100vh;overflow:hidden}</style></head><body><div>x</div></body></html>');
    expect(doc.indexOf("height:auto!important")).toBeGreaterThan(doc.indexOf("overflow:hidden"));
    expect(doc).toContain("width=device-width");
  });
});
import { smartName } from "./chatArtifacts";
describe("smartName", () => {
  it("names files from their title, else falls back", () => {
    expect(smartName("<title>Pomodoro Timer</title>", 1)).toBe("pomodoro-timer");
    expect(smartName("def salesChart():\n pass", 2)).toBe("sales-chart");
    expect(smartName("x = 1", 3)).toBe("aura-3");
  });
});
