import { describe, expect, it } from "vitest";
import {
  maxCustomConnection,
  MAX_CONNECTOR_CATALOG,
  maxCatalogConnection,
} from "../auraMaxCatalog";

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
    for (const id of ["slack", "figma", "box", "swiggy"])
      expect(MAX_CONNECTOR_CATALOG.find((a) => a.id === id)?.setup).toBeTruthy();
  });
  it("never treats a website or Google capability as an authorized MCP account", () => {
    const rows = [
      { url: "", status: "connected" },
      { url: "https://contacts.google.com/", status: "connected" },
    ];
    for (const app of MAX_CONNECTOR_CATALOG.filter((a) => a.mode))
      expect(maxCatalogConnection(app, rows)).toBeUndefined();
  });
  it("matches the existing official endpoint including legacy Canva normalization", () => {
    const app = MAX_CONNECTOR_CATALOG.find((a) => a.id === "canva")!;
    const row = { url: "https://mcp.canva.com/mcp", status: "connected" };
    expect(maxCatalogConnection(app, [row])).toBe(row);
    expect(maxCatalogConnection(app, [{ url: "https://other.example/mcp" }])).toBeUndefined();
  });
  it("keeps Sheets on the existing Drive authorization, without inventing Contacts access", () => {
    expect(MAX_CONNECTOR_CATALOG.find((a) => a.id === "google-sheets")?.googleId).toBe(
      "google_drive",
    );
    expect(MAX_CONNECTOR_CATALOG.find((a) => a.id === "google-contacts")?.mode).toBe("website");
  });
});
