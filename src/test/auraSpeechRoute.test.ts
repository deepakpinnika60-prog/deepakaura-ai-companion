import { afterEach, describe, expect, it, vi } from "vitest";
import { Route } from "../routes/api/tts";
const mocks = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("../lib/requestAuth.server", () => ({
  getRequestUser: mocks.auth,
  signInRequired: () => new Response("Sign in", { status: 401 }),
}));
const post = (body: unknown) =>
  (
    Route as unknown as {
      server: { handlers: { POST: (input: { request: Request }) => Promise<Response> } };
    }
  ).server.handlers.POST({
    request: new Request("http://localhost/api/tts", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  });
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
describe("speech request safety with mocked providers", () => {
  it.each([
    null,
    { text: 23 },
    { text: " " },
    { text: "x".repeat(4501) },
    { text: "Hello", speed: "fast" },
  ])("rejects invalid or oversized speech before upstream: %j", async (body) => {
    mocks.auth.mockResolvedValue({ userId: "test" });
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    expect((await post(body)).status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("keeps speech signed-in only", async () => {
    mocks.auth.mockResolvedValue(null);
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    expect((await post({ text: "Hello" })).status).toBe(401);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("bounds and cancellation-links the provider request and prevents credential redirects", async () => {
    mocks.auth.mockResolvedValue({ userId: "test" });
    vi.stubEnv("ELEVENLABS_API_KEY", "");
    vi.stubEnv("DEEPGRAM_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "mock-only");
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) => new Response("audio"));
    vi.stubGlobal("fetch", fetcher);
    expect((await post({ text: "Hello" })).status).toBe(200);
    const options = fetcher.mock.calls[0]?.[1];
    expect(options?.signal).toBeInstanceOf(AbortSignal);
    expect(options?.redirect).toBe("manual");
  });
  it("does not expose upstream error details", async () => {
    mocks.auth.mockResolvedValue({ userId: "test" });
    vi.stubEnv("ELEVENLABS_API_KEY", "");
    vi.stubEnv("DEEPGRAM_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "mock-only");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("private upstream detail", { status: 503 })),
    );
    const response = await post({ text: "Hello" });
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("private upstream detail");
  });
});
