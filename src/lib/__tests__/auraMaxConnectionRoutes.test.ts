import { beforeEach, describe, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({
  error: null as null | { message: string },
  owner: "owner-a",
  filters: [] as [string, string][],
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({
      select: () => ({
        eq: (key: string, value: string) => {
          fake.filters.push([key, value]);
          return { order: async () => ({ data: [], error: fake.error }) };
        },
      }),
      delete: () => ({
        eq: (key: string, value: string) => {
          fake.filters.push([key, value]);
          return {
            eq: async (key: string, value: string) => {
              fake.filters.push([key, value]);
              return { error: fake.error };
            },
          };
        },
      }),
    }),
  },
}));
vi.mock("@/lib/mcpServer.server", () => ({
  authUserId: async () => fake.owner,
  json: (body: unknown, status = 200) => Response.json(body, { status }),
  err: (error: string, status = 400) => Response.json({ error }, { status }),
  publicConnection: (v: unknown) => v,
}));
vi.mock("@/lib/requestGuard.server", () => ({ readJson: (r: Request) => r.json() }));
vi.mock("@/lib/publicApiPlugins", () => ({ publicApiPlugin: () => false }));
import { Route as ListRoute } from "@/routes/api/mcp.list";
import { Route as DisconnectRoute } from "@/routes/api/mcp.disconnect";
type HandlerRoute = {
  server: { handlers: Record<string, (input: { request: Request }) => Promise<Response>> };
};
const list = (ListRoute as unknown as HandlerRoute).server.handlers["GET"]!;
const disconnect = (DisconnectRoute as unknown as HandlerRoute).server.handlers["POST"]!;
describe("MAX shared connection failures", () => {
  beforeEach(() => {
    fake.error = null;
    fake.filters = [];
  });
  it("a failed lookup is not a successful empty list", async () => {
    fake.error = { message: "offline" };
    expect((await list({ request: new Request("https://example.com/api/mcp/list") })).status).toBe(
      503,
    );
  });
  it("a failed disconnect never reports success", async () => {
    fake.error = { message: "offline" };
    const response = await disconnect({
      request: new Request("https://example.com/api/mcp/disconnect", {
        method: "POST",
        body: JSON.stringify({ id: "connection-a" }),
      }),
    });
    expect(response.status).toBe(503);
    expect(fake.filters).toContainEqual(["user_id", "owner-a"]);
  });
  it("successful lookups retain the verified owner filter", async () => {
    const response = await list({ request: new Request("https://example.com/api/mcp/list") });
    expect(await response.json()).toEqual({ connections: [] });
    expect(fake.filters).toContainEqual(["user_id", "owner-a"]);
  });
});
