import { afterEach, describe, expect, it, vi } from "vitest";
import { fleetStream, resetFleetCooldowns, classifyTask, crowFallbackMessages } from "./auraFleet.server";
vi.mock("./telegram.server", () => ({ sendTelegram: vi.fn(async () => true) }));

afterEach(() => { resetFleetCooldowns(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("CrowLLM last-resort backup", () => {
  it("streams CrowLLM only after existing providers fail, using the free model", async () => {
    vi.stubEnv("GROQ_API_KEY", "groq-test");
    vi.stubEnv("CROWLLM_API_KEY", "crow-test");
    const request = vi.fn(async (url: string, _init: RequestInit) => url.includes("crowllm.com")
      ? new Response('data: {"choices":[{"delta":{"content":"Public answer"}}]}\n\ndata: [DONE]\n')
      : new Response("quota", { status: 429 }));
    vi.stubGlobal("fetch", request);
    let output = "";
    for await (const chunk of fleetStream({ tier: "ultra", task: "general", messages: [{ role: "system", content: "Private memory" }, { role: "user", content: "Explain quantum computing" }], maxTokens: 100, signal: new AbortController().signal })) output += chunk;
    expect(output).toBe("Public answer");
    expect(request.mock.calls.at(0)?.[0]).toContain("groq.com");
    const last = request.mock.calls.at(-1);
    expect(last?.[0]).toBe("https://crowllm.com/v1/chat/completions");
    const body = JSON.parse(String(last?.[1].body));
    expect(body.model).toBe("grok-4.7:free");
    expect(body.stream).toBe(true);
    expect(body.messages).toEqual([{ role: "user", content: "Explain quantum computing" }]);
  });
  it("never uses the Ultra CrowLLM credential for Lite", async () => {
    vi.stubEnv("LITE_GROQ_API_KEY", "lite-test");
    vi.stubEnv("LITE_CROWLLM_API_KEY", "");
    vi.stubEnv("CROWLLM_API_KEY", "ultra-test");
    const request = vi.fn(async (_url: string, _init: RequestInit) => new Response("quota", { status: 429 }));
    vi.stubGlobal("fetch", request);
    await expect((async () => {
      for await (const _ of fleetStream({ tier: "lite", messages: [{ role: "user", content: "Explain gravity" }], maxTokens: 100, signal: new AbortController().signal })) {}
    })()).rejects.toThrow("temporarily unavailable");
    expect(request.mock.calls.some(([url]) => url.includes("crowllm"))).toBe(false);
  });
  it("excludes private asks and protected task types", () => {
    expect(crowFallbackMessages([{ role: "user", content: "Explain my medical report" }], "general")).toBeNull();
    expect(crowFallbackMessages([{ role: "user", content: "Explain gravity" }], "code")).toBeNull();
    expect(crowFallbackMessages([{ role: "user", content: "Explain gravity" }], "document")).toBeNull();
    expect(crowFallbackMessages([{ role: "user", content: "make it better" }], "creative")).toBeNull();
  });
});

describe("separate coding credential", () => {
  it("falls back across Gemini model quotas while retaining the dedicated coding key", async () => {
    vi.stubEnv("GEMINI_CODER_API_KEY", "coder-only");
    vi.stubEnv("GEMINI_API_KEY", "never-spend-chat");
    const models: string[] = [], keys: string[] = [];
    const request = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { model: string };
      models.push(body.model); keys.push(new Headers(init.headers).get("Authorization") ?? "");
      return models.length === 1 ? new Response("quota", { status: 429 }) : new Response('data: {"choices":[{"delta":{"content":"working code"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n');
    });
    vi.stubGlobal("fetch", request);
    let result = "";
    for await (const text of fleetStream({ task: "code", tier: "ultra", messages: [], maxTokens: 100, signal: new AbortController().signal })) result += text;
    expect(result).toBe("working code");
    expect(models).toEqual(["gemini-3-flash-preview", "gemini-2.5-pro"]);
    expect(keys).toEqual(["Bearer coder-only", "Bearer coder-only"]);
  });
  it("does not let a coding model's cooldown suppress the ordinary chat credential", async () => {
    vi.stubEnv("GEMINI_CODER_API_KEY", "coder-only"); vi.stubEnv("GEMINI_API_KEY", "chat-only");
    vi.stubEnv("GEMINI_CODER_MODELS", "gemini-3-flash-preview");
    const request = vi.fn(async (_url: string, init: RequestInit) => new Headers(init.headers).get("Authorization") === "Bearer coder-only"
      ? new Response("quota", { status: 429 }) : new Response('data: {"choices":[{"delta":{"content":"reasoned answer"}}]}\n\ndata: [DONE]\n'));
    vi.stubGlobal("fetch", request);
    await expect((async () => { for await (const _ of fleetStream({ task: "code", messages: [], maxTokens: 100, signal: new AbortController().signal })) {} })()).rejects.toThrow("coding agent");
    let answer = "";
    for await (const text of fleetStream({ task: "reasoning", messages: [], maxTokens: 100, signal: new AbortController().signal })) answer += text;
    expect(answer).toBe("reasoned answer"); expect(request).toHaveBeenCalledTimes(2);
  });
  it("does not use the Ultra coding or chat credential for Lite coding", async () => {
    vi.stubEnv("GEMINI_CODER_API_KEY", "ultra-code"); vi.stubEnv("LITE_GEMINI_CODER_API_KEY", ""); vi.stubEnv("LITE_GEMINI_API_KEY", "lite-chat");
    const request = vi.fn(); vi.stubGlobal("fetch", request);
    await expect((async () => { for await (const _ of fleetStream({ tier: "lite", task: "code", messages: [], maxTokens: 100, signal: new AbortController().signal })) {} })()).rejects.toThrow("coding agent is unavailable");
    expect(request).not.toHaveBeenCalled();
  });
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

describe("fleet resilience", () => {
  it("skips a rate-limited model on the next request and streams the backup", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test"); vi.stubEnv("GROQ_API_KEY", "groq-test");
    const request = vi.fn(async (url: string) => url.includes("googleapis") ? new Response("quota", { status: 429, headers: { "Retry-After": "120" } }) : new Response('data: {"choices":[{"delta":{"content":"backup"}}]}\n\ndata: [DONE]\n'));
    vi.stubGlobal("fetch", request);
    const collect = async () => { let output = ""; for await (const text of fleetStream({ messages: [], task: "creative", maxTokens: 100, signal: new AbortController().signal })) output += text; return output; };
    expect(await collect()).toBe("backup"); expect(await collect()).toBe("backup");
    expect(request.mock.calls.filter(([url]) => url.includes("googleapis"))).toHaveLength(1);
    expect(request.mock.calls.filter(([url]) => url.includes("groq"))).toHaveLength(2);
  });
  it("reports an interrupted stream instead of marking partial text complete", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new ReadableStream({
      start(controller) { controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"partial"}}]}\n')); },
      pull(controller) { controller.error(new Error("disconnected")); },
    }))));
    const collect = async () => { for await (const _ of fleetStream({ messages: [], task: "general", maxTokens: 100, signal: new AbortController().signal })) {} };
    await expect(collect()).rejects.toThrow("partial answer is incomplete");
  });
  it("does not let an older document override the latest public comparison", () => {
    expect(classifyTask([{ role: "user", content: "DOCUMENT INTELLIGENCE MODE old file" }, { role: "user", content: "Compare Python 3.13 vs 3.14 features" }])).toBe("reasoning");
  });
});
describe("router brain", () => {
  const ask = (c: string) => classifyTask([{ role: "user", content: c }]);
  it("keeps greetings on the fast model", () => expect(ask("hello")).toBe("general"));
  it("sends deep or current asks to reasoning", () => { expect(ask("Give me a business strategy for a bakery")).toBe("reasoning"); expect(ask("latest news on AI")).toBe("reasoning"); });
  it("still routes code to the coder", () => expect(ask("fix this python bug")).toBe("code"));
  it("routes Telugu coding asks to the coder", () => expect(ask("python lo prime number script rayi")).toBe("code"));
  it("keeps plain Telugu chat on the Telugu path", () => expect(ask("ela unnav ra")).toBe("telugu"));
  it("lets short follow-ups inherit the conversation topic", () => {
    expect(classifyTask([{ role: "user", content: "build a todo app in react" }, { role: "assistant", content: "..." }, { role: "user", content: "make it faster" }])).toBe("code");
  });
});
