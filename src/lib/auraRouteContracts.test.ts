import { afterEach, describe, expect, it, vi } from "vitest";
import { buildRequest } from "./omniroute/formats.server";
import type { ProviderConfig } from "./omniroute/providers.server";
import { routeChatCompletion, checkProviders } from "./omniroute/router.server";
import { resetHealth } from "./omniroute/health.server";
vi.mock("./omniroute/providers.server", () => ({
  availableProviders: () => ["one", "two"].map(id => ({ id, label: id, baseUrl: `https://${id}.example.org/v1`, format: "openai", apiKey: "test", authHeader: "bearer", textModel: "model", utilityModel: "model", models: [] })),
  nextApiKey: () => "test", markKeyFailure: vi.fn(), markKeySuccess: vi.fn(),
}));
vi.mock("./omniroute/capabilities.server", () => ({ candidateModels: () => [{ id: "model", contextLength: 8192, unsupportedParams: [] }] }));
vi.mock("./omniroute/usage.server", () => ({ extractUsage: () => null, recordUsage: vi.fn(), recordUsageFailure: vi.fn() }));
afterEach(() => { resetHealth(); vi.unstubAllGlobals(); });
const reply = (content: string, finish: string | null = "stop") => Response.json({ choices: [{ message: { content }, finish_reason: finish }] });
const options = () => ({ messages: [{ role: "user" as const, content: "A general question" }], maxTokens: 100, signal: new AbortController().signal });
describe("non-streaming route guardrails", () => {
  it("caps non-streaming small-provider requests too", () => {
    const provider: ProviderConfig = { id:"groq",label:"Groq",baseUrl:"https://example.org/v1",format:"openai",apiKey:"test",apiKeys:["test"],visionModel:"model",authHeader:"bearer",textModel:"model",utilityModel:"model",models:[] };
    const request = buildRequest(provider,"model",options().messages,{maxTokens:8192});
    expect(JSON.parse(String(request.init.body)).max_tokens).toBe(4096);
  });
  it("fails over malformed responses but accepts only complete output", async () => {
    const request = vi.fn().mockResolvedValueOnce(reply("unconfirmed", null)).mockResolvedValueOnce(reply("complete")); vi.stubGlobal("fetch", request);
    expect((await routeChatCompletion(options())).content).toBe("complete"); expect(request).toHaveBeenCalledTimes(2);
  });
  it("never bypasses a provider refusal", async () => {
    const request = vi.fn(async () => reply("declined", "content_filter")); vi.stubGlobal("fetch", request);
    await expect(routeChatCompletion(options())).rejects.toThrow("declined"); expect(request).toHaveBeenCalledOnce();
  });
  it("does not return truncated output as success after the bounded continuation", async () => {
    const request = vi.fn(async () => reply("partial", "length")); vi.stubGlobal("fetch", request);
    await expect(routeChatCompletion({ ...options(), continueOnTruncation: true })).rejects.toThrow("cut off"); expect(request).toHaveBeenCalledTimes(2);
  });
  it("does not hide a refusal during continuation behind the original draft", async () => {
    const request = vi.fn().mockResolvedValueOnce(reply("partial", "length")).mockResolvedValueOnce(reply("declined", "content_filter")); vi.stubGlobal("fetch", request);
    await expect(routeChatCompletion({ ...options(), continueOnTruncation: true })).rejects.toThrow("declined"); expect(request).toHaveBeenCalledTimes(2);
  });
  it("does not start a call or fallback after cancellation", async () => {
    const ctl = new AbortController(); ctl.abort(new Error("User stopped")); const request = vi.fn(); vi.stubGlobal("fetch", request);
    await expect(routeChatCompletion({ ...options(), signal: ctl.signal })).rejects.toThrow("User stopped"); expect(request).not.toHaveBeenCalled();
  });
  it("marks empty HTTP 200 probes as failed instead of green", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply("")));
    const results = await checkProviders(); expect(results).toHaveLength(2); expect(results.every(result => !result.ok)).toBe(true);
  });
});