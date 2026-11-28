import { describe, expect, it } from "vitest";
import { isPublicPlugin, pluginMention } from "../pluginChat";
const apps = [{ id: "a", name: "Microsoft Learn", url: "https://learn.microsoft.com/api/mcp", status: "connected" }];
describe("key-free plugins", () => {
  it("offers verified public services without exposing private accounts", () => {
    expect(isPublicPlugin("https://mcp.deepwiki.com/mcp")).toBe(true);
    expect(isPublicPlugin("https://docs.mcp.cloudflare.com/mcp")).toBe(true);
    expect(isPublicPlugin("https://learn.microsoft.com/api/mcp")).toBe(true);
    expect(isPublicPlugin("https://mcp.context7.com/mcp")).toBe(true);
    expect(isPublicPlugin("https://huggingface.co/mcp")).toBe(true);
    expect(isPublicPlugin("https://mcp.exa.ai/mcp")).toBe(true);
    expect(isPublicPlugin("https://api.githubcopilot.com/mcp/")).toBe(false);
  });
  it("routes multiword mentions with exact name boundaries", () => {
    expect(pluginMention("@Microsoft Learn find Excel docs", apps)?.prompt).toBe("find Excel docs");
    expect(pluginMention("@Microsoft Learning find docs", apps)).toBeNull();
    expect(pluginMention("hello @Microsoft Learn", apps)).toBeNull();
  });
});