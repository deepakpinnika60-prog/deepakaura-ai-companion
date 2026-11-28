import { afterEach, describe, expect, it, vi } from "vitest";
import { parseTavily, tavilySearch } from "./tavily.server";

describe("Tavily search for MAX", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("keeps only real web links and caps the number of sources", () => {
    const hits = parseTavily({ results: [
      { url: "javascript:alert(1)", title: "bad" },
      { url: "https://a.com/x", title: "A", content: "alpha" },
      { url: "https://b.com/y", title: "B", content: "beta", raw_content: "x".repeat(50_000) },
      { url: "https://c.com/z", title: "C" },
    ] }, 2);
    expect(hits.map((h) => h.url)).toEqual(["https://a.com/x", "https://b.com/y"]);
    expect(hits[1].raw?.length).toBe(20_000);
  });

  it("returns nothing for a malformed reply", () => {
    expect(parseTavily({ detail: "error" })).toEqual([]);
  });

  it("never calls the network without a key", async () => {
    vi.stubEnv("TAVILY_API_KEY", "");
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await tavilySearch("anything")).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });

  it("sends the key only to the Tavily endpoint", async () => {
    vi.stubEnv("TAVILY_API_KEY", "tvly-test");
    const f = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ results: [{ url: "https://a.com", title: "A" }] })));
    vi.stubGlobal("fetch", f);
    await tavilySearch("q");
    expect(f.mock.calls[0][0]).toBe("https://api.tavily.com/search");
  });

  it("falls back quietly when Tavily fails", async () => {
    vi.stubEnv("TAVILY_API_KEY", "tvly-test");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("quota", { status: 432 })));
    expect(await tavilySearch("q")).toEqual([]);
  });
});
