import { afterEach, describe, expect, it, vi } from "vitest";
import { fleetStream } from "./auraFleet.server";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("separate coding credential", () => {
  it("uses the coding key for website generation", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-chat-credential");
    vi.stubEnv("GEMINI_CODER_API_KEY", "test-code-credential");
    const request = vi.fn(async () => new Response('data: {"choices":[{"delta":{"content":"code"}}]}\n\ndata: [DONE]\n'));
    vi.stubGlobal("fetch", request);
    for await (const _ of fleetStream({ messages: [{ role: "user", content: "build a website" }], maxTokens: 8192, signal: new AbortController().signal })) { /* consume */ }
    expect(request.mock.calls).toHaveLength(1);
    const init = (request.mock.calls as unknown as [string, RequestInit][])[0]?.[1];
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-code-credential");
  });

  it("never substitutes the chatbot key when the coding key is missing", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-chat-credential");
    vi.stubEnv("GEMINI_CODER_API_KEY", "");
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    const consume = async () => {
      for await (const _ of fleetStream({ task: "code", messages: [], maxTokens: 8192, signal: new AbortController().signal })) { /* consume */ }
    };
    await expect(consume()).rejects.toThrow("coding agent is unavailable");
    expect(request).not.toHaveBeenCalled();
  });

  it("keeps non-coding Gemini requests on the existing chatbot key", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-chat-credential");
    vi.stubEnv("GEMINI_CODER_API_KEY", "test-code-credential");
    const request = vi.fn(async () => new Response('data: {"choices":[{"delta":{"content":"hello"}}]}\n'));
    vi.stubGlobal("fetch", request);
    for await (const _ of fleetStream({ task: "telugu", messages: [], maxTokens: 8192, signal: new AbortController().signal })) { /* consume */ }
    const init = (request.mock.calls as unknown as [string, RequestInit][])[0]?.[1];
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-chat-credential");
  });
});