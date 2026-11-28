import { describe, expect, it } from "vitest";
import { pluginToolCatalog, parsePluginDecision } from "../pluginTools";

describe("plugin tool discovery", () => {
  it("keeps GitHub get_me discoverable after large write schemas", () => {
    const tools = Array.from({ length: 13 }, (_, i) => ({
      name: `write_${i}`, description: "Write a repository file", readOnly: false,
      inputSchema: { description: "x".repeat(2000) },
    }));
    const catalog = pluginToolCatalog([...tools, { name: "get_me", readOnly: true }]);
    expect(JSON.parse(catalog)).toHaveLength(14);
    expect(JSON.parse(catalog)[13].name).toBe("get_me");
    expect(catalog).not.toContain("inputSchema");
  });
  it("parses decisions without accepting arrays or invalid output", () => {
    expect(parsePluginDecision('```json\n{"tool":"get_me","args":{}}\n```')?.tool).toBe("get_me");
    expect(parsePluginDecision("not JSON")).toBeNull();
    expect(parsePluginDecision("[]")).toBeNull();
  });
});