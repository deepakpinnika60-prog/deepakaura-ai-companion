import { afterEach, describe, expect, it, vi } from "vitest";
import { fleetStream, rankProviders, resetFleetCooldowns } from "./auraFleet.server";
vi.mock("./telegram.server", () => ({ sendTelegram: vi.fn(async () => true) }));

afterEach(() => { resetFleetCooldowns(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); });

const OK = (text = "answer") => new Response(`data: {"choices":[{"delta":{"content":"${text}"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n`);
const keys = () => { vi.stubEnv("GEMINI_API_KEY", "g"); vi.stubEnv("GROQ_API_KEY", "q"); vi.stubEnv("CLOUDFLARE_API_TOKEN", "c"); vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "abc123"); };
const ask = async (opts: Partial<Parameters<typeof fleetStream>[0]> & { task: NonNullable<Parameters<typeof fleetStream>[0]["task"]> }) => {
  const models: { provider: string; model: string; attempt: number; fallback: boolean }[] = [];
  let out = "";
  for await (const t of fleetStream({ messages: [{ role: "user", content: "A question" }], maxTokens: 100, signal: new AbortController().signal, tier: "ultra", onModel: m => models.push(m), ...opts })) out += t;
  return { out, served: models.at(-1) };
};

describe("capability-aware provider order", () => {
  it("keeps quick turns on the fast model and gives deep turns each provider's stronger model", () => {
    const quick = rankProviders("general", { tier: "ultra", level: 1 });
    const deep = rankProviders("general", { tier: "ultra", level: 3 });
    expect(quick[0]).toEqual({ id: "groq", model: "qwen/qwen3.8-27b" });
    expect(deep.map(p => p.id)).toEqual(quick.map(p => p.id));
    expect(deep[0]).toEqual({ id: "groq", model: "openai/gpt-oss-120b" });
    expect(deep.find(p => p.id === "gemini")?.model).toBe("gemini-3-flash-preview");
  });
  it("keeps Telugu conversations on the Telugu-first order at every level", () => {
    expect(rankProviders("telugu", { tier: "lite", level: 1 })[0]).toEqual({ id: "gemini", model: "gemini-flash-lite-latest" });
    expect(rankProviders("telugu", { tier: "lite", level: 4 })[0]).toEqual({ id: "gemini", model: "gemini-3-flash-preview" });
  });
  it("prefers the long-context readers for very long input", () => {
    expect(rankProviders("general", { tier: "ultra", inputChars: 5000 })[0]?.id).toBe("groq");
    expect(rankProviders("general", { tier: "ultra", inputChars: 90_000 })[0]?.id).toBe("gemini");
  });
  it("never adds a provider that is not on the task's ladder", () => {
    for (const task of ["general", "telugu", "reasoning", "creative", "data", "document", "vision"] as const) {
      const ids = rankProviders(task, { tier: "lite", level: 4, inputChars: 100_000 }).map(p => p.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).not.toContain("crowllm");
    }
  });
});

describe("reasoning effort", () => {
  it("sends the plan's effort only to models that document the setting", async () => {
    keys();
    const bodies: { model: string; reasoning_effort?: string }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { bodies.push(JSON.parse(String(init.body))); return url.includes("googleapis") ? new Response("down", { status: 503 }) : url.includes("groq") ? new Response("down", { status: 503 }) : OK(); }));
    const { served } = await ask({ task: "reasoning", effort: "medium", level: 3 });
    expect(bodies[0]).toMatchObject({ model: "gemini-3-flash-preview", reasoning_effort: "medium" });
    expect(bodies[1]).toMatchObject({ model: "openai/gpt-oss-120b", reasoning_effort: "medium" });
    expect(bodies[2]?.model).toContain("llama");
    expect(bodies[2]).not.toHaveProperty("reasoning_effort");
    expect(served).toMatchObject({ provider: "cloudflare", fallback: true, attempt: 2 });
  });
  it("defaults to low effort, and high for the Think switch", async () => {
    keys();
    const bodies: { reasoning_effort?: string }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => { bodies.push(JSON.parse(String(init.body))); return OK(); }));
    await ask({ task: "reasoning" });
    await ask({ task: "reasoning", thinking: true });
    expect(bodies.map(b => b.reasoning_effort)).toEqual(["low", "high"]);
  });
});

describe("failure handling and fallback record", () => {
  it("reports no fallback when the first choice answers", async () => {
    keys();
    vi.stubGlobal("fetch", vi.fn(async () => OK()));
    expect((await ask({ task: "general" })).served).toMatchObject({ provider: "groq", attempt: 0, fallback: false });
  });
  it("records a fallback on a deep turn instead of downgrading silently", async () => {
    keys();
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.includes("groq") ? new Response("busy", { status: 429 }) : OK()));
    const { served, out } = await ask({ task: "general", level: 3 });
    expect(out).toBe("answer");
    expect(served).toMatchObject({ provider: "gemini", fallback: true });
    const record = log.mock.calls.find(c => c[0] === "[fleet.fallback]");
    expect(record).toBeTruthy();
    expect(JSON.parse(String(record?.[1]))).toMatchObject({ task: "general", level: 3, provider: "gemini", passed: 1 });
    expect(String(record?.[1])).not.toContain("A question");
  });
  it("stops calling a model that keeps rejecting requests and moves it to the back", async () => {
    keys();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const request = vi.fn(async (url: string) => url.includes("groq") ? new Response("bad", { status: 400 }) : OK());
    vi.stubGlobal("fetch", request);
    for (let i = 0; i < 4; i++) expect((await ask({ task: "general" })).out).toBe("answer");
    // First rejection may be request-specific; the second starts a cooldown, so later requests skip it.
    expect(request.mock.calls.filter(([url]) => String(url).includes("groq"))).toHaveLength(2);
    expect(rankProviders("general", { tier: "ultra" }).at(-1)?.id).toBe("groq");
    expect(rankProviders("general", { tier: "ultra" })[0]?.id).toBe("gemini");
  });
  it("backs off longer after each consecutive failure and recovers after a success", async () => {
    keys();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-16T00:00:00Z"));
    let groqUp = false;
    const request = vi.fn(async (url: string) => url.includes("groq") && !groqUp ? new Response("down", { status: 500 }) : OK(url.includes("groq") ? "groq" : "backup"));
    vi.stubGlobal("fetch", request);
    const groqCalls = () => request.mock.calls.filter(([url]) => String(url).includes("groq")).length;
    await ask({ task: "general" });                       // failure 1 → 15 s
    vi.setSystemTime(Date.now() + 16_000);
    await ask({ task: "general" });                       // failure 2 → 60 s
    expect(groqCalls()).toBe(2);
    vi.setSystemTime(Date.now() + 30_000);
    await ask({ task: "general" });                       // still cooling: a flat 15 s would have retried here
    expect(groqCalls()).toBe(2);
    vi.setSystemTime(Date.now() + 31_000);
    groqUp = true;
    // Cooldown over, but a model that failed twice stays behind the working ones for five minutes.
    expect((await ask({ task: "general" })).out).toBe("backup");
    expect(groqCalls()).toBe(2);
    vi.setSystemTime(Date.now() + 5 * 60_000);
    expect((await ask({ task: "general" })).out).toBe("groq");
    expect(rankProviders("general", { tier: "ultra" })[0]?.id).toBe("groq");
  });
  it("fails with a clear error, not an empty success, when every provider is down", async () => {
    keys();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));
    await expect(ask({ task: "general" })).rejects.toThrow("temporarily unavailable");
  });
  it("fails over on a timeout-style network error and on malformed output", async () => {
    keys();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async (url: string) => { if (url.includes("groq")) throw new Error("network timeout"); if (url.includes("googleapis")) return new Response("data: not-json\n\n"); return OK("third"); }));
    const { out, served } = await ask({ task: "general" });
    expect(out).toBe("third");
    expect(served).toMatchObject({ provider: "cloudflare", fallback: true });
  });
});
