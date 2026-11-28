import { afterEach, describe, expect, it, vi } from "vitest";
import { beginConnect, toolResultText } from "../mcpClient.server";
import { publicApiCall } from "../publicApiPlugins.server";
import { isPublicPlugin } from "../pluginChat";
import { publicApiGrounding } from "../publicApiGrounding.server";

afterEach(() => vi.unstubAllGlobals());
describe("curated public REST plugins", () => {
  it("keeps built-in data sources out of Plugins", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    for (const url of ["https://api.frankfurter.dev/v1", "https://openlibrary.org/search.json", "https://api.dictionaryapi.dev/api/v2/entries/en"]) {
      expect(isPublicPlugin(url)).toBe(false);
      await expect(beginConnect(url, "https://aura.example/api/mcp/callback", "state")).rejects.toThrow("not a plugin");
    }
    expect(fetcher).not.toHaveBeenCalled();
    expect(isPublicPlugin("https://api.frankfurter.dev.evil.test/v1")).toBe(false);
  });
  it("converts the requested amount using a dated actual rate", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ date: "2026-11-13", rates: { INR: 94.25 } }));
    vi.stubGlobal("fetch", fetcher);
    const result = await publicApiCall("https://api.frankfurter.dev/v1", "tools/call", { name: "convert_currency", arguments: { from: "USD", to: "INR", amount: 100 } });
    expect(JSON.parse(toolResultText(result))).toMatchObject({ converted: 9425, date: "2026-11-13", amount: 100 });
    expect(fetcher.mock.calls[0][0].hostname).toBe("api.frankfurter.dev");
    expect(fetcher.mock.calls[0][1].redirect).toBe("error");
  });
  it("adds source data automatically for an ordinary message without an app mention", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ date: "2026-11-13", rates: { INR: 94.25 } })));
    const result = await publicApiGrounding("100 dollars ni rupees lo convert chey", async () => JSON.stringify({ id: "frankfurter", tool: "convert_currency", args: { from: "USD", to: "INR", amount: 100 } }));
    expect(result).toContain('"converted":9425');
    expect(result).toContain("2026-11-13");
    expect(result).toContain("https://api.frankfurter.dev");
  });
  it("does not call the planner for unrelated chat", async () => {
    const planner = vi.fn();
    expect(await publicApiGrounding("Hello, how are you?", planner)).toBeNull();
    expect(planner).not.toHaveBeenCalled();
  });
  it("does not call unknown tools or invent data on upstream failure", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("", { status: 429 }));
    vi.stubGlobal("fetch", fetcher);
    expect(await publicApiGrounding("define beautiful", async () => '{"id":"unknown","tool":"fetch_url","args":{}}')).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    expect(await publicApiGrounding("define beautiful", async () => '{"id":"free-dictionary","tool":"define_word","args":{"word":"beautiful"}}')).toContain("LOOKUP UNAVAILABLE");
  });
  it("validates service actions and bounds book limits", async () => {
    await expect(publicApiCall("https://openlibrary.org/search.json", "tools/call", { name: "search_books", arguments: { query: "books", limit: 11 } })).rejects.toThrow();
    await expect(publicApiCall("https://openlibrary.org/search.json", "tools/call", { name: "delete_book", arguments: {} })).rejects.toThrow("not available");
    await expect(publicApiCall("https://api.dictionaryapi.dev/api/v2/entries/en", "tools/call", { name: "define_word", arguments: { word: "../../secret" } })).rejects.toThrow();
  });
  it("keeps book source links and publication facts", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ numFound: 1, docs: [{ key: "/works/OL27482W", title: "The Hobbit", author_name: ["J.R.R. Tolkien"], first_publish_year: 1937 }] })));
    const result = await publicApiCall("https://openlibrary.org/search.json", "tools/call", { name: "search_books", arguments: { query: "The Hobbit" } });
    expect(JSON.parse(toolResultText(result)).books[0]).toMatchObject({ firstPublished: 1937, source: "https://openlibrary.org/works/OL27482W" });
  });
  it("reports upstream failure instead of inventing a result", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 429 })));
    await expect(publicApiCall("https://api.dictionaryapi.dev/api/v2/entries/en", "tools/call", { name: "define_word", arguments: { word: "beautiful" } })).rejects.toThrow("429");
  });
});