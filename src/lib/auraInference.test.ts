import { describe, expect, it } from "vitest";
import { InferenceContractError, inferenceCooldownKey, readInferenceEvents, validateInferenceInput } from "./auraInference";

async function collect(bytes: Uint8Array[], failure = false) {
  let index = 0;
  const reader = new ReadableStream<Uint8Array>({
    pull(controller) {
      const next = bytes[index++];
      if (next) controller.enqueue(next);
      else if (failure) controller.error(new Error("network lost"));
      else controller.close();
    },
  }).getReader();
  const events = [];
  try { for await (const event of readInferenceEvents(reader)) events.push(event); }
  finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  return events;
}
const encode = (text: string) => new TextEncoder().encode(text);
const frame = (text: string, finish: string | null = "stop") => `data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: finish }] })}\n\n`;

describe("provider-independent streaming protocol", () => {
  it.each(["తెలుగు English हिन्दी", "こんにちは 🌍", "مرحبا بالعالم", "a\nb\t\"c\""])("preserves fragmented Unicode: %s", async text => {
    const bytes = encode(frame(text) + "data: [DONE]\n\n");
    const events = await collect(Array.from(bytes, byte => new Uint8Array([byte])));
    expect(events.map(e => e.text).join("")).toBe(text);
    expect(events.at(-1)?.done).toBe(true);
  });
  it.each(["\n", "\r\n", "\r"])("accepts fragmented SSE line separator %j", async separator => {
    const bytes = encode(": keepalive\n\nevent: message\nid: 1\ndata: {\ndata: \"choices\": [{\"delta\":{\"content\":\"ok\"},\"finish_reason\":\"stop\"}]}\n\n".replaceAll("\n", separator));
    expect((await collect(Array.from(bytes, b => new Uint8Array([b])))).map(e => e.text).join("")).toBe("ok");
  });
  it("dispatches the final event even without a trailing newline", async () => {
    expect((await collect([encode(frame("final").trimEnd())]))[0]?.text).toBe("final");
  });
  it("accepts usage-only and null content frames without invented text", async () => {
    const events = await collect([encode('data: {"choices":[],"usage":{"total_tokens":2}}\n\ndata: {"choices":[{"delta":{"content":null},"finish_reason":"stop"}]}\n\n')]);
    expect(events.map(e => e.text).join("")).toBe(""); expect(events).toHaveLength(2);
  });
  it("rejects a silent EOF without a completion marker", async () => {
    await expect(collect([encode(frame("partial", null))])).rejects.toThrow("incomplete");
  });
  it("retains network failures as failures rather than normal EOF", async () => {
    await expect(collect([encode(frame("partial", null))], true)).rejects.toThrow("network lost");
  });
  it.each(['{"error":{"message":"private upstream detail"}}', '{"choices":[{"delta":{"content":7}}]}', '{"choices":[{"delta":{"tool_calls":[{}]}}]}', '{"choices":[{"delta":{},"finish_reason":"tool_calls"}]}', '{"choices":[{"delta":{},"finish_reason":7}]}', '{broken', 'null'])("rejects malformed and unsupported provider frames: %s", async data => {
    await expect(collect([encode(`data: ${data}\n\n`)])).rejects.toBeInstanceOf(InferenceContractError);
  });
  it("never exposes private upstream error details", async () => {
    await expect(collect([encode('data: {"error":{"message":"private upstream detail"}}\n\n')])).rejects.not.toThrow("private upstream detail");
  });
  it("bounds unfinished upstream event memory", async () => {
    await expect(collect([encode("data: " + "x".repeat(1_048_577))])).rejects.toThrow("oversized");
  });
  it("keeps credential categories and tiers in distinct cooldown namespaces", () => {
    const keys = [inferenceCooldownKey("lite", "gemini", "model"), inferenceCooldownKey("ultra", "gemini", "model"), inferenceCooldownKey("lite", "gemini", "model", true), inferenceCooldownKey("lite", "gemini", "other")];
    expect(new Set(keys).size).toBe(4);
  });
});

describe("input contracts", () => {
  it.each(["తెలుగులో వివరించు", "ela unnav", "你好", "مرحبا", "fix this code\nconst a = 1"])("accepts meaningful input without language conversion: %s", text => {
    expect(() => validateInferenceInput([{ role: "user", content: text }], 100)).not.toThrow();
  });
  it.each([0, -1, NaN, Infinity, 1.5])("rejects invalid output budget %s", budget => {
    expect(() => validateInferenceInput([{ role: "user", content: "hello" }], budget)).toThrow("budget");
  });
  it.each([{ messages: [] }, { messages: [{ role: "system", content: "Instructions" }] }, { messages: [{ role: "user", content: " \n\t" }] }, { messages: [{ role: "user", content: [{ type: "text", text: " " }] }] }])("rejects absent user input %j", ({ messages }) => {
    expect(() => validateInferenceInput(messages, 100)).toThrow(InferenceContractError);
  });
  it("accepts image-only input using the existing compatible image format", () => {
    expect(() => validateInferenceInput([{ role: "user", content: [{ type: "image_url", image_url: { url: "data:image/png;base64,AA==" } }] }], 100)).not.toThrow();
  });
  it.each([{ content: null }, { content: 42 }, { content: [{ type: "text", text: 7 }] }, { content: [{ type: "image_url", image_url: {} }] }, { content: [{ type: "audio" }] }])("rejects malformed content %j", ({ content }) => {
    expect(() => validateInferenceInput([{ role: "user", content }], 100)).toThrow(InferenceContractError);
  });
  it("rejects unsupported roles", () => {
    expect(() => validateInferenceInput([{ role: "developer-override", content: "hello" }], 100)).toThrow("message");
  });
});