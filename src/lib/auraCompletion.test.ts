import { describe, expect, it } from "vitest";
import { completionState } from "./auraCompletion";
describe("cross-adapter completion semantics", () => {
  it.each(["stop", "STOP", "end_turn"])("requires a real completed terminal state %s", reason => {
    const format = reason === "STOP" ? "gemini" : reason === "end_turn" ? "claude" : "openai";
    const payload = format === "gemini" ? { candidates: [{ finishReason: reason }] } : format === "claude" ? { stop_reason: reason } : { choices: [{ finish_reason: reason }] };
    expect(completionState(payload, format)).toBe("complete");
  });
  it.each(["length", "MAX_TOKENS", "max_tokens"])("never confuses output limit %s with completion", reason => {
    const format = reason === "MAX_TOKENS" ? "gemini" : reason === "max_tokens" ? "claude" : "openai";
    const payload = format === "gemini" ? { candidates: [{ finishReason: reason }] } : format === "claude" ? { stop_reason: reason } : { choices: [{ finish_reason: reason }] };
    expect(completionState(payload, format)).toBe("truncated");
  });
  it("propagates safety refusals in every supported protocol", () => {
    expect(() => completionState({ choices: [{ finish_reason: "content_filter" }] })).toThrow("declined");
    expect(() => completionState({ choices: [{ message: { refusal: "declined" }, finish_reason: "stop" }] })).toThrow("declined");
    expect(() => completionState({ candidates: [], promptFeedback: { blockReason: "SAFETY" } }, "gemini")).toThrow("declined");
    expect(() => completionState({ stop_reason: "refusal" }, "claude")).toThrow("declined");
  });
  it.each([{}, null, { choices: [] }, { choices: [{ finish_reason: "tool_calls" }] }])("rejects missing/unsupported completion state", payload => {
    expect(() => completionState(payload)).toThrow();
  });
});