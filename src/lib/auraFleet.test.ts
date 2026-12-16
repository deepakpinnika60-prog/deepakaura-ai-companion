import { afterEach, describe, expect, it, vi } from "vitest";
import { fleetStream, resetFleetCooldowns, classifyTask, crowFallbackMessages, fleetMashup } from "./auraFleet.server";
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
    for await (const text of fleetStream({ task: "code", tier: "ultra", messages: [{ role: "user", content: "A general task" }], maxTokens: 100, signal: new AbortController().signal })) result += text;
    expect(result).toBe("working code");
    expect(models).toEqual(["gemini-3-flash-preview", "gemini-flash-latest"]);
    expect(keys).toEqual(["Bearer coder-only", "Bearer coder-only"]);
  });
  it("does not let a coding model's cooldown suppress the ordinary chat credential", async () => {
    vi.stubEnv("GEMINI_CODER_API_KEY", "coder-only"); vi.stubEnv("GEMINI_API_KEY", "chat-only");
    vi.stubEnv("GEMINI_CODER_MODELS", "gemini-3-flash-preview");
    const request = vi.fn(async (_url: string, init: RequestInit) => new Headers(init.headers).get("Authorization") === "Bearer coder-only"
      ? new Response("quota", { status: 429 }) : new Response('data: {"choices":[{"delta":{"content":"reasoned answer"}}]}\n\ndata: [DONE]\n'));
    vi.stubGlobal("fetch", request);
    await expect((async () => { for await (const _ of fleetStream({ task: "code", messages: [{ role: "user", content: "A general task" }], maxTokens: 100, signal: new AbortController().signal })) {} })()).rejects.toThrow("coding agent");
    let answer = "";
    for await (const text of fleetStream({ task: "reasoning", messages: [{ role: "user", content: "A general task" }], maxTokens: 100, signal: new AbortController().signal })) answer += text;
    expect(answer).toBe("reasoned answer"); expect(request).toHaveBeenCalledTimes(2);
  });
  it("does not use the Ultra coding or chat credential for Lite coding", async () => {
    vi.stubEnv("GEMINI_CODER_API_KEY", "ultra-code"); vi.stubEnv("LITE_GEMINI_CODER_API_KEY", ""); vi.stubEnv("LITE_GEMINI_API_KEY", "lite-chat");
    const request = vi.fn(); vi.stubGlobal("fetch", request);
    await expect((async () => { for await (const _ of fleetStream({ tier: "lite", task: "code", messages: [{ role: "user", content: "A general task" }], maxTokens: 100, signal: new AbortController().signal })) {} })()).rejects.toThrow("coding agent is unavailable");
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
      for await (const _ of fleetStream({ task: "code", messages: [{ role: "user", content: "A general task" }], maxTokens: 8192, signal: new AbortController().signal })) { /* consume */ }
    };
    await expect(consume()).rejects.toThrow("coding agent is unavailable");
    expect(request).not.toHaveBeenCalled();
  });

  it("keeps non-coding Gemini requests on the existing chatbot key", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-chat-credential");
    vi.stubEnv("GEMINI_CODER_API_KEY", "test-code-credential");
    const request = vi.fn(async () => new Response('data: {"choices":[{"delta":{"content":"hello"},"finish_reason":"stop"}]}\n'));
    vi.stubGlobal("fetch", request);
    for await (const _ of fleetStream({ task: "telugu", messages: [{ role: "user", content: "A general task" }], maxTokens: 8192, signal: new AbortController().signal })) { /* consume */ }
    const init = (request.mock.calls as unknown as [string, RequestInit][])[0]?.[1];
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-chat-credential");
  });
});

describe("fleet resilience", () => {
  it("skips a rate-limited model on the next request and streams the backup", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test"); vi.stubEnv("GROQ_API_KEY", "groq-test");
    const request = vi.fn(async (url: string) => url.includes("googleapis") ? new Response("quota", { status: 429, headers: { "Retry-After": "120" } }) : new Response('data: {"choices":[{"delta":{"content":"backup"}}]}\n\ndata: [DONE]\n'));
    vi.stubGlobal("fetch", request);
    const collect = async () => { let output = ""; for await (const text of fleetStream({ messages: [{ role: "user", content: "A general task" }], task: "creative", maxTokens: 100, signal: new AbortController().signal })) output += text; return output; };
    expect(await collect()).toBe("backup"); expect(await collect()).toBe("backup");
    expect(request.mock.calls.filter(([url]) => url.includes("googleapis"))).toHaveLength(1);
    expect(request.mock.calls.filter(([url]) => url.includes("groq"))).toHaveLength(2);
  });
  it("reports an interrupted stream instead of marking partial text complete", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new ReadableStream({
      start(controller) { controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n')); },
      pull(controller) { controller.error(new Error("disconnected")); },
    }))));
    const collect = async () => { for await (const _ of fleetStream({ messages: [{ role: "user", content: "A general task" }], task: "general", maxTokens: 100, signal: new AbortController().signal })) {} };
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


describe("inference contract and terminal behavior", () => {
  const collect = async (task: "general" | "reasoning" = "general") => {
    let answer = "";
    for await (const delta of fleetStream({ task, messages: [{ role: "user", content: "A general task" }], maxTokens: 100, signal: new AbortController().signal })) answer += delta;
    return answer;
  };
  const event = (text: string, finish: string | null = "stop") => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: finish }] })}\n\ndata: [DONE]\n\n`);
  it("rejects blank user input without any provider call", async () => {
    const request = vi.fn(); vi.stubGlobal("fetch", request);
    await expect((async () => { for await (const _ of fleetStream({ messages: [{ role: "user", content: " \n\t" }], maxTokens: 100, signal: new AbortController().signal })) {} })()).rejects.toThrow("enter a message");
    expect(request).not.toHaveBeenCalled();
  });
  it.each(["content_filter", "refusal"])("does not route around a %s decision", async reason => {
    vi.stubEnv("GROQ_API_KEY", "groq-test"); vi.stubEnv("GEMINI_API_KEY", "gemini-test");
    const frame = reason === "refusal" ? { delta: { refusal: "declined" }, finish_reason: null } : { delta: {}, finish_reason: reason };
    const request = vi.fn(async () => new Response(`data: ${JSON.stringify({ choices: [frame] })}\n\n`)); vi.stubGlobal("fetch", request);
    await expect(collect()).rejects.toThrow("declined"); expect(request).toHaveBeenCalledOnce();
  });
  it("fails over malformed events before output without treating errors as empty success", async () => {
    vi.stubEnv("GROQ_API_KEY", "groq-test"); vi.stubEnv("GEMINI_API_KEY", "gemini-test");
    const request = vi.fn(async (url: string) => url.includes("groq") ? new Response('data: {"error":{"message":"upstream failed"}}\n\n') : event("recovered"));
    vi.stubGlobal("fetch", request); expect(await collect()).toBe("recovered"); expect(request).toHaveBeenCalledTimes(2);
  });
  it("resumes a silently interrupted answer without dropping its prefix", async () => {
    vi.stubEnv("GROQ_API_KEY", "groq-test"); vi.stubEnv("GEMINI_API_KEY", "gemini-test");
    const request = vi.fn(async (url: string, _init: RequestInit) => url.includes("groq") ? new Response('data: {"choices":[{"delta":{"content":"First "}}]}\n\n') : event("second"));
    vi.stubGlobal("fetch", request); expect(await collect()).toBe("First second");
    const body = JSON.parse(String(request.mock.calls[1]?.[1].body));
    expect(body.messages.at(-2)).toEqual({ role: "assistant", content: "First " });
  });
  it("continues output limits on the same model with the generated prefix", async () => {
    vi.stubEnv("GROQ_API_KEY", "groq-test");
    const request = vi.fn(async (_url: string, _init: RequestInit) => request.mock.calls.length === 1 ? event("First ", "length") : event("second"));
    vi.stubGlobal("fetch", request); expect(await collect()).toBe("First second"); expect(request).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(request.mock.calls[1]?.[1].body)).messages.at(-2).content).toBe("First ");
  });
  it("never marks an answer complete after exhausting bounded continuation", async () => {
    vi.stubEnv("GROQ_API_KEY", "groq-test"); vi.stubEnv("GEMINI_API_KEY", "gemini-test");
    const request = vi.fn(async () => event("More ", "length")); vi.stubGlobal("fetch", request);
    await expect(collect()).rejects.toThrow("output limit"); expect(request).toHaveBeenCalledTimes(3);
  });
  it("does not mark a failed continuation complete and resumes on a backup", async () => {
    vi.stubEnv("GROQ_API_KEY", "groq-test"); vi.stubEnv("GEMINI_API_KEY", "gemini-test");
    const request = vi.fn(async (url: string) => url.includes("googleapis") ? event("second") : request.mock.calls.length === 1 ? event("First ", "length") : new Response("quota", { status: 429 }));
    vi.stubGlobal("fetch", request); expect(await collect()).toBe("First second"); expect(request).toHaveBeenCalledTimes(3);
  });
  it("shares model cooldowns with independent research calls", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test"); vi.stubEnv("GROQ_API_KEY", "groq-test");
    const request = vi.fn(async (url: string) => url.includes("googleapis") ? new Response("quota", { status: 429 }) : event("backup"));
    vi.stubGlobal("fetch", request); await collect("reasoning");
    request.mockImplementation(async () => new Response(JSON.stringify({ choices: [{ message: { content: "review" }, finish_reason: "stop" }] })));
    await fleetMashup("A public question", new AbortController().signal);
    expect(request.mock.calls.filter(([url]) => url.includes("googleapis"))).toHaveLength(1);
  });
  it("honors explicit cancellation without starting a fallback", async () => {
    vi.stubEnv("GROQ_API_KEY", "groq-test"); vi.stubEnv("GEMINI_API_KEY", "gemini-test");
    const ctl = new AbortController();
    const request = vi.fn(async () => { ctl.abort(); throw new DOMException("cancelled", "AbortError"); }); vi.stubGlobal("fetch", request);
    await expect((async () => { for await (const _ of fleetStream({ messages: [{ role: "user", content: "A general task" }], task: "general", maxTokens: 100, signal: ctl.signal })) {} })()).rejects.toThrow("cancelled");
    expect(request).toHaveBeenCalledOnce();
  });
});

describe("coding backups and key loading", () => {
  it("builds on a coding backup when the dedicated coding key is out of quota, never on the chat keys", async () => {
    vi.stubEnv("GEMINI_CODER_API_KEY", "coder-only"); vi.stubEnv("GEMINI_CODER_MODELS", "gemini-3-flash-preview");
    vi.stubEnv("GEMINI_API_KEY", "chat-gemini"); vi.stubEnv("GROQ_API_KEY", "chat-groq"); vi.stubEnv("MISTRAL_API_KEY", "backup");
    const keys: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      const key = new Headers(init.headers).get("Authorization") ?? ""; keys.push(key);
      return key === "Bearer coder-only" ? new Response("quota", { status: 429 }) : new Response('data: {"choices":[{"delta":{"content":"app"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n');
    }));
    let out = "";
    for await (const t of fleetStream({ task: "code", messages: [{ role: "user", content: "A general task" }], maxTokens: 100, signal: new AbortController().signal })) out += t;
    expect(out).toBe("app");
    expect(keys).toEqual(["Bearer coder-only", "Bearer backup"]);
  });
  it("still refuses to build when only chat keys exist", async () => {
    vi.stubEnv("GEMINI_CODER_API_KEY", ""); vi.stubEnv("GEMINI_API_KEY", "chat-gemini"); vi.stubEnv("GROQ_API_KEY", "chat-groq");
    const request = vi.fn(); vi.stubGlobal("fetch", request);
    await expect((async () => { for await (const _ of fleetStream({ task: "code", messages: [{ role: "user", content: "A general task" }], maxTokens: 100, signal: new AbortController().signal })) {} })()).rejects.toThrow("coding agent");
    expect(request).not.toHaveBeenCalled();
  });
});

describe("a dropped connection", () => {
  const drop = () => new Response('data: {"choices":[{"delta":{"content":"half "}}]}\n\n');
  const full = (text: string) => new Response(`data: {"choices":[{"delta":{"content":"${text}"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n`);
  it("tries the same coding model once more and continues the answer instead of failing the build", async () => {
    vi.stubEnv("GEMINI_CODER_API_KEY", "coder-only");
    const models: string[] = [], prompts: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { model: string; messages: { role: string; content: string }[] };
      models.push(body.model); prompts.push(body.messages.at(-1)?.content ?? "");
      return models.length === 1 ? drop() : full("done");
    }));
    let out = "";
    for await (const t of fleetStream({ task: "code", messages: [{ role: "user", content: "A general task" }], maxTokens: 100, signal: new AbortController().signal })) out += t;
    expect(out).toBe("half done");
    expect(models).toEqual(["gemini-3-flash-preview", "gemini-3-flash-preview"]);
    expect(prompts[1]).toContain("Continue exactly where you stopped");
  });
  it("moves to the next model when the same one drops twice", async () => {
    vi.stubEnv("GEMINI_CODER_API_KEY", "coder-only");
    const models: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      models.push((JSON.parse(String(init.body)) as { model: string }).model);
      return models.length <= 2 ? drop() : full("end");
    }));
    let out = "";
    for await (const t of fleetStream({ task: "code", messages: [{ role: "user", content: "A general task" }], maxTokens: 100, signal: new AbortController().signal })) out += t;
    expect(out).toBe("half half end");
    expect(models).toEqual(["gemini-3-flash-preview", "gemini-3-flash-preview", "gemini-flash-latest"]);
  });
  it("never stitches two halves of a JSON answer together; the caller asks again", async () => {
    vi.stubEnv("GEMINI_CODER_API_KEY", "coder-only");
    const request = vi.fn(async () => drop()); vi.stubGlobal("fetch", request);
    await expect((async () => { for await (const _ of fleetStream({ task: "code", jsonOutput: true, messages: [{ role: "user", content: "Return JSON" }], maxTokens: 100, signal: new AbortController().signal })) {} })()).rejects.toThrow("Response interrupted");
    expect(request).toHaveBeenCalledTimes(1);
    // The model is not put on hold for one drop, so the caller's second request reaches it again.
    vi.stubGlobal("fetch", vi.fn(async () => full("{}")));
    let out = "";
    for await (const t of fleetStream({ task: "code", jsonOutput: true, messages: [{ role: "user", content: "Return JSON" }], maxTokens: 100, signal: new AbortController().signal })) out += t;
    expect(out).toBe("{}");
  });
});
