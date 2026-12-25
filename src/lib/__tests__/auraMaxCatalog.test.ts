import { describe, expect, it } from "vitest";
import { maxCustomConnection, MAX_CONNECTOR_CATALOG } from "../auraMaxCatalog";

describe("MAX custom service boundaries", () => {
  it("accepts an official public HTTPS endpoint and a trimmed name", () => {
    expect(maxCustomConnection(" Todoist ", "https://ai.todoist.net/mcp")).toEqual({
      name: "Todoist",
      url: "https://ai.todoist.net/mcp",
    });
  });
  it.each([
    "http://service.example/mcp",
    "https://user:secret@service.example/mcp",
    "https://service.example/mcp?key=private",
    "https://service.example/mcp#private",
    "https://127.0.0.1/mcp",
    "https://localhost/mcp",
    "https://internal.local/mcp",
    "https://[::1]/mcp",
  ])("rejects unsafe or credential-bearing link %s", (url) => {
    expect(() => maxCustomConnection("App", url)).toThrow();
  });
  it("requires a bounded name", () => {
    expect(() => maxCustomConnection(" ", "https://ai.todoist.net/mcp")).toThrow();
    expect(() => maxCustomConnection("a".repeat(61), "https://ai.todoist.net/mcp")).toThrow();
  });
  it("registration-dependent services are not ordinary connect options", () => {
    for (const id of ["slack", "figma", "box"])
      expect(MAX_CONNECTOR_CATALOG.find((a) => a.id === id)?.setup).toBeTruthy();
  });
});
