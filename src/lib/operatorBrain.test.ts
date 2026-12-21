import { afterEach, describe, expect, it, vi } from "vitest";
import { coderLLM, operatorLLM, resetOperatorCooldowns } from "./operatorBrain.server";

const ok = (text: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content: text }, finish_reason: "stop" }] }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

afterEach(() => {
  resetOperatorCooldowns();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("bounded agent inference", () => {
  it("never accepts an incomplete agent response as a finished plan", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
    const request = vi.fn(async () => Response.json({ choices: [{ message: { content: '{"action":' }, finish_reason: "length" }] }));
    vi.stubGlobal("fetch", request);
    await expect(operatorLLM("plan", "Plan", "A public topic")).rejects.toThrow("cut off");
    expect(request).toHaveBeenCalledOnce();
  });
  it("does not bypass a refusal on another model", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-key"); vi.stubEnv("GEMINI_API_KEY", "other-test-key");
    const request = vi.fn(async () => Response.json({ choices: [{ message: { content: "", refusal: "declined" }, finish_reason: "stop" }] }));
    vi.stubGlobal("fetch", request);
    await expect(operatorLLM("plan", "Plan", "A public topic")).rejects.toThrow("declined");
    expect(request).toHaveBeenCalledOnce();
  });
  it("rejects pre-cancelled calls without spending a provider request", async () => {
    const ctl = new AbortController(); ctl.abort(new Error("User stopped"));
    const request = vi.fn(); vi.stubGlobal("fetch", request);
    await expect(operatorLLM("plan", "Plan", "A topic", { abortSignal: ctl.signal })).rejects.toThrow("User stopped");
    await expect(coderLLM("Code", "A topic", { signal: { cancelled: true } })).rejects.toThrow("cancelled");
    expect(request).not.toHaveBeenCalled();
  });
  it("enforces the whole-call budget even if a provider ignores cancellation", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
    const request = vi.fn(() => new Promise<Response>(() => {})); vi.stubGlobal("fetch", request);
    await expect(operatorLLM("plan", "Plan", "A topic", { budgetMs: 25 })).rejects.toMatchObject({ name: "TimeoutError" });
    expect(request).toHaveBeenCalledOnce();
  });
});

describe("coding credential", () => {
  it("never spends the chat key when the coding key is missing", async () => {
    vi.stubEnv("GEMINI_API_KEY", "chat-key");
    vi.stubEnv("GEMINI_CODER_API_KEY", "");
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    await expect(coderLLM("write python", "make a chart")).rejects.toThrow("coding agent is unavailable");
    expect(request).not.toHaveBeenCalled();
  });

  it("uses the coding key for code writing", async () => {
    vi.stubEnv("GEMINI_API_KEY", "chat-key");
    vi.stubEnv("GEMINI_CODER_API_KEY", "code-key");
    const request = vi.fn(async () => ok("print(1)"));
    vi.stubGlobal("fetch", request);
    expect(await coderLLM("write python", "make a chart")).toBe("print(1)");
    const [url, init] = (request.mock.calls as unknown as [string, RequestInit][])[0];
    expect(url).toContain("generativelanguage.googleapis.com");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer code-key");
  });

  it("keeps ordinary composing on the chat key", async () => {
    vi.stubEnv("GEMINI_API_KEY", "chat-key");
    vi.stubEnv("GEMINI_CODER_API_KEY", "code-key");
    const request = vi.fn(async () => ok("summary"));
    vi.stubGlobal("fetch", request);
    expect(await operatorLLM("compose", "write the report", "GOAL: x")).toBe("summary");
    const init = (request.mock.calls as unknown as [string, RequestInit][])[0]?.[1];
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer chat-key");
  });
});

describe("cancellable screenshot decisions", () => {
  it("does not spend a visual call after Stop", async () => {
    const { visionLook } = await import("./operatorBrain.server");
    vi.stubEnv("GEMINI_API_KEY", "test-key"); const request = vi.fn(); vi.stubGlobal("fetch", request);
    const ctl = new AbortController(); ctl.abort();
    await expect(visionLook("an-image", "Plan", "A task", { abortSignal: ctl.signal })).rejects.toThrow("cancelled"); expect(request).not.toHaveBeenCalled();
  });
  it("uses one visual call instead of a separate look and plan call", async () => {
    const { visionLook } = await import("./operatorBrain.server");
    vi.stubEnv("GEMINI_API_KEY", "test-key"); const request = vi.fn(async () => ok('{"status":"done","proof":"Observed file"}')); vi.stubGlobal("fetch", request);
    expect(await visionLook("an-image", "Plan", "A task", { maxTokens: 1600 })).toContain("Observed file"); expect(request).toHaveBeenCalledOnce();
    const calls = request.mock.calls as unknown as [string, RequestInit][];
    expect(JSON.parse(String(calls[0]?.[1].body))["max_tokens"]).toBe(1600);
  });
});
