import { afterEach, describe, expect, it, vi } from "vitest";
import { Route } from "../routes/api/jarvis-chat";

type Completion = { messages: { role: string; content: unknown }[]; task?: string; tier: string; thinking?: boolean };
const mocks = vi.hoisted(() => ({ auth: vi.fn(), guest: vi.fn(), quota: vi.fn(), complete: vi.fn(), stream: vi.fn(), deliberate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("../lib/requestAuth.server", () => ({ getRequestUser: mocks.auth, consumeGuestChat: mocks.guest }));
vi.mock("../integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: mocks.quota } }));
vi.mock("../lib/usage.server", () => ({ usageLimit: async () => 50, limitMessage: () => "Daily chat limit" }));
vi.mock("../lib/auraTextCompletion.server", () => ({ completeAuraText: mocks.complete }));
vi.mock("../lib/auraDeliberation.server", () => ({ deliberate: mocks.deliberate }));
vi.mock("../lib/chatStream.server", () => ({ streamChatResponse: mocks.stream }));
vi.mock("../lib/auraChatDecision.server", () => ({ decideChatActions: async () => ({ research: false, pictures: false, subject: "" }) }));
vi.mock("../lib/turnReceipt.server", () => ({ issueTurnReceipt: async () => null }));

const post = (input: unknown) =>
  (Route as unknown as { server: { handlers: { POST: (input: { request: Request }) => Promise<Response> } } }).server.handlers.POST({
    request: new Request("http://localhost/api/jarvis-chat", { method: "POST", body: JSON.stringify(input) }),
  });
const system = (messages: { role: string; content: unknown }[]) => messages.filter((m) => m.role === "system").map((m) => String(m.content)).join("\n\n");
afterEach(() => vi.resetAllMocks());

describe("JSON and streaming chat share one plan, one identity and one provider-bound view", () => {
  it("masks private values, leads with the safety note and scrubs provider identity in JSON replies", async () => {
    mocks.auth.mockResolvedValue(null);
    mocks.guest.mockResolvedValue(true);
    mocks.complete.mockResolvedValue({ content: "I am a large language model trained by Google. A neural network learns from examples.", provider: "groq", model: "m", truncated: false });
    const response = await post({ messages: [{ role: "user", content: "My number is 9876543210. Tell me how a neural network learns from examples" }] });
    expect(response.status).toBe(200);
    const sent = mocks.complete.mock.calls[0]?.[0] as Completion;
    expect(String(sent.messages[0]?.content)).toContain("AURA Shield");
    expect(String(sent.messages.at(-1)?.content)).toContain("[PHONE]");
    expect(JSON.stringify(sent.messages)).not.toContain("9876543210");
    const body = (await response.json()) as { reply: string; brain: { task: string } };
    expect(body.reply).not.toMatch(/Google/);
    expect(body.reply).toContain("neural network learns");
    expect(sent.task).toBe(body.brain.task);
  });

  it("gives both transports the same core instructions, language directive and provider task", async () => {
    mocks.auth.mockResolvedValue(null);
    mocks.guest.mockResolvedValue(true);
    mocks.complete.mockResolvedValue({ content: "సరే.", provider: "groq", model: "m", truncated: false });
    mocks.stream.mockReturnValue(new Response("{}"));
    const messages = [{ role: "user", content: "కంప్యూటర్ అంటే ఏమిటి" }, { role: "assistant", content: "కంప్యూటర్ ఒక యంత్రం." }, { role: "user", content: "why?" }];
    await post({ messages });
    await post({ messages, stream: true });
    const json = mocks.complete.mock.calls[0]?.[0] as Completion;
    const streamed = mocks.stream.mock.calls[0]?.[0] as { messages: { role: string; content: unknown }[]; context: string[]; task: string };
    const core = system(streamed.messages);
    expect(core).toContain("developed by Neuron");
    expect(system(json.messages)).toContain(core);
    for (const section of streamed.context) expect(system(json.messages)).toContain(section);
    expect(streamed.context.join("\n")).toContain("Reply language: Telugu (Telugu script)");
    expect(json.task).toBe(streamed.task);
  });

  it("lifts deep-thinking plain chat to the reasoning ladder in JSON as streaming does", async () => {
    mocks.auth.mockResolvedValue({ userId: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", sb: {} });
    mocks.quota.mockResolvedValue({ data: { ok: true }, error: null });
    mocks.complete.mockResolvedValue({ content: "{\"verdict\":\"approved\",\"answer\":\"\"}", provider: "groq", model: "m", truncated: false });
    mocks.deliberate.mockResolvedValue({ answer: "Hello.", outcome: "consensus", candidates: 2 });
    await post({ messages: [{ role: "user", content: "hello there my friend" }], thinking: true, grounding: false }).catch(() => undefined);
    // With the Think switch on, both transports hand a reasoning turn to the shared deliberation step instead of a single completion.
    const sent = mocks.deliberate.mock.calls[0]?.[0] as { task: string; level?: number; auto?: boolean };
    expect(sent.task).toBe("reasoning");
    expect(sent.auto).toBeUndefined();
  });

  it("leaves spoken replies to the voice language rule instead of the transcript's script", async () => {
    mocks.auth.mockResolvedValue({ userId: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", sb: {} });
    mocks.quota.mockResolvedValue({ data: { ok: true }, error: null });
    mocks.complete.mockResolvedValue({ content: "బాగున్నాను.", provider: "groq", model: "m", truncated: false });
    const response = await post({ messages: [{ role: "user", content: "आप कैसे हैं आज" }], voice: true, grounding: false });
    expect(response.status).toBe(200);
    const prompt = system((mocks.complete.mock.calls[0]?.[0] as Completion).messages);
    expect(prompt).toContain("VOICE MODE");
    expect(prompt).not.toContain("Reply language:");
  });
});
