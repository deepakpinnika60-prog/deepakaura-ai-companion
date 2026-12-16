import { afterEach, describe, expect, it, vi } from "vitest";
import { isGameRequest, APP_BUILDER_DIRECTIVE } from "./appBuilder";
import { fleetStream, resetFleetCooldowns } from "./auraFleet.server";
import { appDocument } from "./auraApps";
import { previewDocument } from "./chatArtifacts";
vi.mock("./telegram.server", () => ({ sendTelegram: vi.fn(async () => true) }));
afterEach(() => { resetFleetCooldowns(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("app builder", () => {
  it("recognises game requests in English and Telugu", () => {
    expect(isGameRequest("build a candy crush game")).toBe(true);
    expect(isGameRequest("oka snake ఆట cheyi")).toBe(true);
    expect(isGameRequest("build an expense tracker")).toBe(false);
  });
  it("tells the builder about in-app AURA intelligence and responsive layout", () => {
    expect(APP_BUILDER_DIRECTIVE).toContain("aura.ask");
    expect(APP_BUILDER_DIRECTIVE).toContain("360px");
  });
  it("asks for full-scale, animated builds without naming sample products", () => {
    expect(APP_BUILDER_DIRECTIVE).toContain("MOTION:");
    expect(APP_BUILDER_DIRECTIVE).toContain("GAME FEEL:");
    expect(APP_BUILDER_DIRECTIVE).toContain("prefers-reduced-motion");
    // The instructions must work for any request, so they never describe one particular product.
    expect(APP_BUILDER_DIRECTIVE).not.toMatch(/spotify|candy crush|match-3/i);
  });
  it("apps can show real https pictures but still cannot call the network", () => {
    const doc = previewDocument("<html><body>x</body></html>");
    expect(doc).toContain("img-src data: blob: https:");
    expect(doc).toContain("connect-src 'none'");
  });
  it("exposes window.aura inside My Apps", () => {
    expect(appDocument("<html><head></head><body></body></html>", {}, "c1")).toContain("window.aura=Object.freeze");
  });
});

describe("fleet continuation", () => {
  it("uses JSON mode only when a planner explicitly requests it and only the dedicated coding key", async () => {
    vi.stubEnv("GEMINI_CODER_API_KEY", "dedicated-test");
    vi.stubEnv("GEMINI_CODER_MODELS", "gemini-test");
    const request = vi.fn(async (_url: string, _init: RequestInit) => new Response('data: {"choices":[{"delta":{"content":"{}"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n'));
    vi.stubGlobal("fetch", request);
    for await (const _ of fleetStream({ tier: "ultra", task: "code", messages: [{ role: "user", content: "Return JSON" }], jsonOutput: true, maxTokens: 20, signal: new AbortController().signal })) { /* collect */ }
    const init = request.mock.calls[0]?.[1];
    expect(JSON.parse(String(init?.body)).response_format).toEqual({ type: "json_object" });
    expect(init?.headers).toMatchObject({ Authorization: "Bearer dedicated-test" });
  });
  it("continues an answer that stopped at max_tokens instead of cutting it off", async () => {
    vi.stubEnv("GROQ_API_KEY", "groq-test");
    const bodies: string[] = [];
    const replies = [
      'data: {"choices":[{"delta":{"content":"Hello "},"finish_reason":"length"}]}\n\ndata: [DONE]\n',
      'data: {"choices":[{"delta":{"content":"world"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n',
    ];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => { bodies.push(String(init.body)); return new Response(replies[bodies.length - 1] ?? ""); }));
    let out = "";
    for await (const t of fleetStream({ tier: "ultra", task: "general", messages: [{ role: "user", content: "hi there friend" }], maxTokens: 10, signal: new AbortController().signal })) out += t;
    expect(out).toBe("Hello world");
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toContain("Continue exactly where you stopped");
  });
  it("resumes on the next provider when one dies mid-answer", async () => {
    vi.stubEnv("GROQ_API_KEY", "groq-test");
    vi.stubEnv("GEMINI_API_KEY", "gemini-test");
    const bodies: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      bodies.push(String(init.body));
      if (url.includes("groq")) return new Response(new ReadableStream({
        start(c) { c.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"Part one "}}]}\n\n')); },
        pull(c) { c.error(new Error("disconnected")); },
      }));
      return new Response('data: {"choices":[{"delta":{"content":"part two"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n');
    }));
    let out = "";
    for await (const t of fleetStream({ tier: "ultra", task: "general", messages: [{ role: "user", content: "tell me a long thing" }], maxTokens: 50, signal: new AbortController().signal })) out += t;
    expect(out).toBe("Part one part two");
    expect(bodies[1]).toContain("Part one");
  });
});
