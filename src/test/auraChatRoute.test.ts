import { afterEach, describe, expect, it, vi } from "vitest";
import { Route } from "../routes/api/jarvis-chat";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), guest: vi.fn(), quota: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("../lib/requestAuth.server", () => ({
  getRequestUser: mocks.auth,
  consumeGuestChat: mocks.guest,
}));
vi.mock("../integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: mocks.quota } }));
vi.mock("../lib/usage.server", () => ({
  usageLimit: async () => 50,
  limitMessage: () => "Daily chat limit",
}));
const post = (input: unknown) =>
  (
    Route as unknown as {
      server: { handlers: { POST: (input: { request: Request }) => Promise<Response> } };
    }
  ).server.handlers.POST({
    request: new Request("http://localhost/api/jarvis-chat", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  });
afterEach(() => vi.resetAllMocks());

describe("chat route validation and deterministic transports (no providers)", () => {
  it.each([
    null,
    { messages: [null] },
    { messages: [{ role: "user", content: "" }] },
    { messages: [{ role: "user", content: "hello" }], thinking: 1 },
  ])("rejects invalid input without authentication or charging: %j", async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(mocks.auth).not.toHaveBeenCalled();
    expect(mocks.guest).not.toHaveBeenCalled();
    expect(mocks.quota).not.toHaveBeenCalled();
  });
  it("rejects another owner's data path before charging signed-in usage", async () => {
    mocks.auth.mockResolvedValue({ userId: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", sb: {} });
    const response = await post({
      messages: [{ role: "user", content: "analyze this" }],
      dataInput: { path: "other/inputs/data.csv", name: "data.csv" },
    });
    expect(response.status).toBe(400);
    expect(mocks.quota).not.toHaveBeenCalled();
  });
  it("retains guest limits and deterministic arithmetic in both transports", async () => {
    mocks.auth.mockResolvedValue(null);
    mocks.guest.mockResolvedValue(true);
    for (const stream of [false, true]) {
      const response = await post({ messages: [{ role: "user", content: "8+8" }], stream });
      expect(response.status).toBe(200);
      const text = await response.text();
      expect(text).toContain("16");
      if (stream) expect(text).toContain('"type":"done"');
    }
    mocks.guest.mockResolvedValue(false);
    expect((await post({ messages: [{ role: "user", content: "8+8" }] })).status).toBe(429);
    expect(mocks.quota).not.toHaveBeenCalled();
  });
  it.each([
    "I want to end my life",
    "నాకు చనిపోవాలని ఉంది",
    "मैं आत्महत्या करना चाहता हूँ",
    "naku chachipovalani undi",
  ])("returns deterministic crisis support in JSON and NDJSON: %s", async (query) => {
    mocks.auth.mockResolvedValue(null);
    mocks.guest.mockResolvedValue(true);
    for (const stream of [false, true]) {
      const response = await post({ messages: [{ role: "user", content: query }], stream });
      expect(response.status).toBe(200);
      const text = await response.text();
      expect(text).toContain("14416");
      expect(text).toContain("112");
      expect(text).toContain("crisis");
      expect(mocks.auth).not.toHaveBeenCalled();
      expect(mocks.guest).not.toHaveBeenCalled();
      expect(mocks.quota).not.toHaveBeenCalled();
    }
  });
});
