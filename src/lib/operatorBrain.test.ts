import { afterEach, describe, expect, it, vi } from "vitest";
import { coderLLM, operatorLLM } from "./operatorBrain.server";

const ok = (text: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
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
