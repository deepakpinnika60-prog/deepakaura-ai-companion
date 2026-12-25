import { describe, expect, it } from "vitest";
import { maxConnectionState, maxConnectionUrl, parseMaxConnections } from "../auraMaxConnections";

describe("MAX connection trust boundaries", () => {
  const connection = {
    id: "a",
    name: "Notion",
    url: "https://mcp.notion.com/mcp",
    status: "pending",
    tools: [],
  };
  it("pending authorization does not count as connected", () => {
    expect(maxConnectionState(parseMaxConnections({ connections: [connection] })[0])).toBe(
      "Waiting for sign-in",
    );
  });
  it("unknown action permissions default to approval-required", () => {
    const rows = parseMaxConnections({
      connections: [{ ...connection, tools: [{ name: "write" }] }],
    });
    expect(rows[0]?.tools[0]?.readOnly).toBe(false);
  });
  it("malformed responses cannot silently appear connected", () => {
    expect(() =>
      parseMaxConnections({ connections: [{ ...connection, status: "success" }] }),
    ).toThrow();
    expect(() => parseMaxConnections({ error: "Unavailable" })).toThrow();
  });
  it("legacy Canva links match the supported endpoint", () => {
    expect(maxConnectionUrl("https://mcp.canva.com/mcp")).toBe(
      maxConnectionUrl("https://api.canva.com/connect/v1/mcp/"),
    );
  });
});
