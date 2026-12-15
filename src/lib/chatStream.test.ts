import { afterEach, describe, expect, it, vi } from "vitest";
import { streamChatResponse } from "./chatStream.server";
import type { FleetMsg } from "./auraFleet.server";

const mocks = vi.hoisted(() => ({
  draft: "",
  correction: "",
  failure: "",
  reviewUnavailable: false,
  calls: [] as { tier?: string; messages: FleetMsg[] }[],
  review: vi.fn(),
  panel: vi.fn(async () => []),
}));
vi.mock("./auraFleet.server", () => ({
  classifyTask: (msgs: FleetMsg[]) =>
    String(msgs.at(-1)?.content).includes("code") ? "code" : "reasoning",
  fleetMashup: mocks.panel,
  fleetStream: async function* (opts: { tier?: string; messages: FleetMsg[] }) {
    mocks.calls.push(opts);
    if (mocks.draft) yield mocks.draft;
    if (mocks.failure) throw new Error(mocks.failure);
  },
}));
vi.mock("./auraCognition.server", async (importOriginal) => {
  const original = await importOriginal<typeof import("./auraCognition.server")>();
  return {
    ...original,
    verify: async (opts: { draft: string; tier?: string; evidence?: string }) => {
      mocks.review(opts);
      return {
        answer: mocks.correction || opts.draft,
        corrected: !!mocks.correction,
        review: mocks.reviewUnavailable ? "unavailable" : mocks.correction ? "revised" : "approved",
      };
    },
  };
});
afterEach(() => {
  mocks.calls = [];
  mocks.draft = "";
  mocks.correction = "";
  mocks.failure = "";
  mocks.reviewUnavailable = false;
  mocks.review.mockClear();
  mocks.panel.mockClear();
});
const response = (question: string, thinking = false) =>
  streamChatResponse({
    messages: [{ role: "user", content: question }],
    sources: [],
    maxTokens: 4096,
    tier: "lite",
    thinking,
    signal: new AbortController().signal,
    fallback: async () => "fallback",
    prepare: async () => ({ context: "[1] Real evidence" }),
  });
describe("chat pipeline preflight", () => {
  it("keeps search thumbnails out of explicitly text-only answers", async () => {
    mocks.draft = "A grounded text answer.";
    const image = "https://images.example.org/search-photo.jpg";
    const text = await streamChatResponse({
      messages: [{ role: "user", content: "Compare transport reliability, without pictures" }],
      sources: [],
      maxTokens: 100,
      tier: "lite",
      signal: new AbortController().signal,
      fallback: async () => "fallback",
      prepare: async () => ({
        context: "evidence",
        sources: [
          {
            title: "Source",
            url: "https://example.org/source",
            snippet: "reference",
            pictures: [{ url: image, description: "Transport" }],
          },
        ],
      }),
    }).text();
    expect(text).not.toContain(`![`);
    expect(text).not.toContain("aura-pics");
    expect(
      mocks.calls.some((call) =>
        call.messages.some((m) => typeof m.content === "string" && m.content.includes(image)),
      ),
    ).toBe(false);
  });
  it("reviews sourced ordinary answers before showing a stale draft", async () => {
    mocks.draft = "The current release is an older version.";
    mocks.correction = "I could not confirm the current release.";
    const text = await streamChatResponse({
      messages: [{ role: "user", content: "Find the latest official release" }],
      sources: [],
      maxTokens: 100,
      tier: "lite",
      reviewEvidence: true,
      signal: new AbortController().signal,
      fallback: async () => "fallback",
      prepare: async () => ({
        context: "Current UTC date: 2026-12-13. [1] Release announcement",
        sources: [{ title: "Source", url: "https://example.org", snippet: "reference" }],
      }),
    }).text();
    expect(mocks.review).toHaveBeenCalledOnce();
    expect(text).not.toContain(mocks.draft);
    expect(text).toContain(mocks.correction);
  });
  it("does not certify research when its reviewer is unavailable", async () => {
    mocks.draft = "A guessed current price is 999.";
    mocks.reviewUnavailable = true;
    const text = await streamChatResponse({
      messages: [{ role: "user", content: "Find the current price" }],
      sources: [],
      maxTokens: 100,
      tier: "lite",
      reviewEvidence: true,
      signal: new AbortController().signal,
      fallback: async () => "fallback",
      prepare: async () => ({ context: "reference" }),
    }).text();
    expect(text).not.toContain(mocks.draft);
    expect(text).toContain("couldn't confirm");
    expect(text).toContain('"type":"done"');
  });
  it("keeps a usable non-research Think reply when the optional critic is down", async () => {
    mocks.draft = "The tilted axis changes the sunlight each hemisphere receives.";
    mocks.reviewUnavailable = true;
    const text = await response("Explain the seasons", true).text();
    expect(mocks.review).toHaveBeenCalledOnce();
    expect(text).toContain(mocks.draft);
    expect(text).not.toContain("couldn't reliably verify");
    expect(text).toContain('"type":"done"');
  });
  it("preserves the same optional-review policy on an empty-stream fallback", async () => {
    mocks.reviewUnavailable = true;
    // Difficult reasoning requests review without entering multi-path Think.
    const text = await streamChatResponse({
      messages: [{ role: "user", content: "Explain this logic puzzle" }],
      sources: [],
      maxTokens: 100,
      tier: "lite",
      signal: new AbortController().signal,
      fallback: async () => "Earth has a tilted axis.",
    }).text();
    expect(text).toContain("Earth has a tilted axis.");
    expect(text).toContain('"type":"done"');
  });
  it("uses evidence and verifies the empty-stream fallback before display", async () => {
    mocks.reviewUnavailable = true;
    const fallback = vi.fn(
      async (_messages: FleetMsg[], _signal: AbortSignal) =>
        "A guessed fallback release is version 99.",
    );
    const text = await streamChatResponse({
      messages: [{ role: "user", content: "Find the current official release" }],
      sources: [],
      maxTokens: 100,
      tier: "lite",
      reviewEvidence: true,
      signal: new AbortController().signal,
      fallback,
      prepare: async () => ({ context: "DATED SOURCE EVIDENCE" }),
    }).text();
    expect(fallback.mock.calls[0]?.[0]).toEqual(
      expect.arrayContaining([expect.objectContaining({ content: "DATED SOURCE EVIDENCE" })]),
    );
    expect(mocks.review).toHaveBeenCalledOnce();
    expect(text).not.toContain("version 99");
    expect(text).toContain("couldn't confirm");
  });
  it("blocks known broken code on the empty-stream fallback", async () => {
    mocks.reviewUnavailable = true;
    const text = await streamChatResponse({
      messages: [{ role: "user", content: "write code" }],
      sources: [],
      maxTokens: 100,
      tier: "lite",
      signal: new AbortController().signal,
      fallback: async () => "```js\nconst a = ;\n```",
    }).text();
    expect(text).toContain('"type":"error"');
    expect(text).not.toContain('"type":"delta"');
    expect(text).not.toContain('"type":"done"');
  });
  it("does not announce completion for excessive output", async () => {
    mocks.draft = "x".repeat(70_000);
    const text = await response("A general explanation").text();
    expect(text).toContain("output limit");
    expect(text).not.toContain('"type":"done"');
  });
  it("cleans known citations but keeps the evidence in the model input", async () => {
    mocks.draft = "The source supports this statement [1].";
    const text = await streamChatResponse({
      messages: [{ role: "user", content: "Explain this finding" }],
      sources: [],
      maxTokens: 100,
      tier: "lite",
      signal: new AbortController().signal,
      fallback: async () => "fallback",
      prepare: async () => ({
        context: "[1] Verified source text",
        sources: [{ title: "Source", url: "https://example.org", snippet: "reference" }],
      }),
    }).text();
    const events = text
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { type: string; text?: string });
    expect(
      events
        .filter((e) => e.type === "delta")
        .map((e) => e.text)
        .join(""),
    ).toBe("The source supports this statement.");
    expect(
      mocks.calls.some((c) => c.messages.some((m) => m.content === "[1] Verified source text")),
    ).toBe(true);
  });
  it("preserves short partial text when the provider fails before the tail is flushed", async () => {
    mocks.draft = "A short unfinished answer";
    mocks.failure = "provider disconnected";
    const text = await response("A general explanation").text();
    expect(text).toContain("A short unfinished answer");
    expect(text).toContain('"type":"error"');
    expect(text).not.toContain('"type":"done"');
  });
  it("does not emit an unreviewed draft or done when the reviewer is unavailable", async () => {
    mocks.draft = "```js\nconst x = 16;\n```";
    mocks.reviewUnavailable = true;
    const text = await response("write code", true).text();
    expect(text).toContain('"type":"error"');
    expect(text).not.toContain('"type":"delta"');
    expect(text).not.toContain('"type":"done"');
  });
  it("repairs a text-only build request before showing it", async () => {
    mocks.draft = "A calculator adds numbers.";
    mocks.correction = "```html calculator.html\n<html><button>8</button></html>\n```";
    const text = await response("build a calculator with code").text();
    expect(mocks.review).toHaveBeenCalledOnce();
    expect(text).not.toContain("A calculator adds numbers.");
    expect(text).toContain("calculator.html");
    expect(text).toContain('"type":"done"');
  });
  it("repairs code before any broken draft reaches the user", async () => {
    mocks.draft = "```js\nconst x = ;\n```";
    mocks.correction = "```js\nconst x = 16;\n```";
    const text = await response("write code").text();
    expect(text).not.toContain("const x = ;");
    expect(text).toContain("const x = 16");
    expect(mocks.review.mock.calls[0]?.[0].tier).toBe("lite");
    expect(mocks.calls[0]?.tier).toBe("lite");
    expect(text).toContain('"type":"done"');
  });
  it("does not open a broken app when repair still fails", async () => {
    mocks.draft = "```html\n<html><script>const x = ;</script></html>\n```";
    const text = await response("write code").text();
    expect(text).toContain('"type":"error"');
    expect(text).not.toContain('"type":"delta"');
    expect(text).not.toContain('"type":"done"');
  });
  it("checks explicit maths and retains retrieved evidence during review", async () => {
    mocks.draft = "8 + 8 = 17";
    mocks.correction = "8 + 8 = 16";
    const text = await response("calculate the result").text();
    expect(text).toContain("8 + 8 = 16");
    expect(text).not.toContain("8 + 8 = 17");
    expect(mocks.review.mock.calls[0]?.[0].evidence).toBe("[1] Real evidence");
  });
  it("does not spend a review pass on already-valid ordinary arithmetic", async () => {
    mocks.draft = "8 + 8 = 16";
    await response("calculate the result").text();
    expect(mocks.review).not.toHaveBeenCalled();
  });
  it("finishes with honest uncertainty when arithmetic repair still fails", async () => {
    mocks.draft = "8 + 8 = 17";
    const text = await response("calculate the result").text();
    expect(text).not.toContain("8 + 8 = 17");
    expect(text).toContain("couldn't reliably verify");
    expect(text).toContain('"type":"done"');
  });
  it("never leaks hidden image markers", async () => {
    mocks.draft = "A clear explanation.";
    const text = await response("Explain this subject").text();
    expect(text).not.toContain("<!--aura-pics");
  });
  it("keeps visible partial text but does not emit done after an interrupted stream", async () => {
    mocks.draft = "A partial explanation. ".repeat(10);
    mocks.failure = "Response interrupted. The partial answer is incomplete.";
    const text = await response("A general explanation").text();
    expect(text).toContain('"type":"delta"');
    expect(text).toContain("A partial explanation");
    expect(text).toContain('"type":"error"');
    expect(text).not.toContain('"type":"done"');
  });
  it("ends a refusal without sending a draft or invoking an alternate completion", async () => {
    mocks.failure = "The AI service declined this request.";
    const fallback = vi.fn(async () => "must not be called");
    const text = await streamChatResponse({
      messages: [{ role: "user", content: "A general explanation" }],
      sources: [],
      maxTokens: 100,
      signal: new AbortController().signal,
      fallback,
      prepare: async () => ({ context: "evidence" }),
    }).text();
    expect(text).toContain('"type":"error"');
    expect(text).not.toContain('"type":"delta"');
    expect(text).not.toContain('"type":"done"');
    expect(fallback).not.toHaveBeenCalled();
  });
});

describe("stream lifecycle cancellation", () => {
  it("handles a request already cancelled before the initial brain event", async () => {
    const controller = new AbortController(); controller.abort();
    const fallback = vi.fn(async () => "never");
    const response = streamChatResponse({ messages: [{ role: "user", content: "Explain seasons" }], sources: [], maxTokens: 100, signal: controller.signal, brain: { v: 2 }, fallback });
    expect(await response.text()).toBe("");
    expect(fallback).not.toHaveBeenCalled();
  });
  it("cancels pending preparation without invoking the provider or fallback", async () => {
    const controller = new AbortController();
    let began!: () => void;
    const ready = new Promise<void>(resolve => { began = resolve; });
    const fallback = vi.fn(async () => "never");
    const response = streamChatResponse({ messages: [{ role: "user", content: "Explain seasons" }], sources: [], maxTokens: 100, signal: controller.signal, fallback, prepare: async () => { began(); return new Promise(() => {}); } });
    const text = response.text(); await ready; controller.abort();
    const result = await text;
    expect(result).not.toContain('"type":"done"');
    expect(result).not.toContain('"type":"delta"');
    expect(mocks.calls).toHaveLength(0);
    expect(fallback).not.toHaveBeenCalled();
  });
});
