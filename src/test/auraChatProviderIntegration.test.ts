import { afterEach, describe, expect, it, vi } from "vitest";
import { Route } from "../routes/api/jarvis-chat";
const mocks = vi.hoisted(() => ({
  generation: vi.fn(),
  review: vi.fn(),
  grounding: vi.fn(),
  quota: vi.fn(),
  draft: "The supplied public evidence supports this answer.",
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("../lib/requestAuth.server", () => ({
  consumeGuestChat: vi.fn(),
  getRequestUser: async () => ({ userId: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", sb: {} }),
}));
vi.mock("../integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: mocks.quota } }));
vi.mock("../lib/usage.server", () => ({
  usageLimit: async () => 50,
  limitMessage: () => "Daily chat limit",
}));
vi.mock("../lib/auraChatDecision.server", () => ({
  decideChatActions: async (opts: { enabled: boolean }) => ({
    research: opts.enabled,
    pictures: false,
    subject: "",
  }),
}));
vi.mock("../lib/chatGrounding.server", () => ({
  publicGrounding: async (gate: { research: boolean }) => {
    mocks.grounding(gate);
    return gate.research ? "PUBLIC SOURCE: verified fixture value, dated 2026-12-15." : null;
  },
}));
vi.mock("../lib/auraFleet.server", () => ({
  classifyTask: () => "general",
  fleetMashup: async () => [],
  fleetStream: async function* (opts: unknown) {
    mocks.generation(opts);
    yield mocks.draft;
  },
}));
vi.mock("../lib/auraTextCompletion.server", () => ({
  completeAuraText: async (opts: unknown) => {
    mocks.generation(opts);
    return { content: mocks.draft, provider: "mock", model: "mock" };
  },
}));
vi.mock("../lib/auraReplyReview.server", () => ({
  reviewAuraReply: async (opts: { draft: string }) => {
    mocks.review(opts);
    return opts.draft;
  },
}));
vi.mock("../lib/omniroute/router.server", () => ({
  routeChatCompletion: vi.fn(),
  OmniRouteError: class extends Error {},
}));
afterEach(() => vi.clearAllMocks());
const post = (stream: boolean) =>
  (
    Route as unknown as {
      server: { handlers: { POST: (input: { request: Request }) => Promise<Response> } };
    }
  ).server.handlers.POST({
    request: new Request("http://localhost/api/jarvis-chat", {
      method: "POST",
      body: JSON.stringify({
        messages: [
          { role: "user", content: "Find the latest official public release announcement" },
        ],
        stream,
      }),
    }),
  });
describe("mock provider chat transport integration", () => {
  it("shares the public evidence and review context across JSON and NDJSON", async () => {
    mocks.quota.mockResolvedValue({ data: { ok: true }, error: null });
    for (const stream of [false, true]) {
      const response = await post(stream);
      expect(response.status).toBe(200);
      const text = await response.text();
      expect(text).toContain(mocks.draft);
      if (stream) expect(text).toContain('"type":"done"');
    }
    expect(mocks.grounding).toHaveBeenCalledTimes(2);
    expect(mocks.generation).toHaveBeenCalledTimes(2);
    expect(mocks.review).toHaveBeenCalledTimes(2);
    const reviews = mocks.review.mock.calls.map(
      (call) => call[0] as { evidence: string; tier: string },
    );
    expect(reviews[0]?.evidence).toContain("PUBLIC SOURCE");
    expect(reviews[1]?.evidence).toBe(reviews[0]?.evidence);
    expect(reviews.map((r) => r.tier)).toEqual(["lite", "lite"]);
    for (const [opts] of mocks.generation.mock.calls as [{ messages: { content: unknown }[] }][])
      expect(opts.messages.some((m) => String(m.content).includes("PUBLIC SOURCE"))).toBe(true);
  });
  it("blocks allowance failures before any mock provider or retrieval", async () => {
    mocks.quota.mockResolvedValue({ data: { ok: false }, error: null });
    expect((await post(true)).status).toBe(429);
    expect(mocks.generation).not.toHaveBeenCalled();
    expect(mocks.grounding).not.toHaveBeenCalled();
  });
});
