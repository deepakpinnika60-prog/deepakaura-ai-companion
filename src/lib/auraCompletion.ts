import { InferenceContractError } from "./auraInference";

/** Non-streaming adapters share the same terminal semantics as the SSE reader. */
export function completionState(payload: unknown, format: "openai" | "gemini" | "claude" = "openai"): "complete" | "truncated" {
  if (!payload || typeof payload !== "object") throw new InferenceContractError("protocol", "Invalid completion response.");
  const data = payload as Record<string, unknown>;
  let finish: unknown;
  let refusal = false;
  if (format === "gemini") {
    const candidates = Array.isArray(data["candidates"]) ? data["candidates"] : [];
    const first = candidates[0] as { finishReason?: unknown } | undefined;
    finish = first?.finishReason;
    refusal = Boolean(data["promptFeedback"] && typeof data["promptFeedback"] === "object" && "blockReason" in data["promptFeedback"]);
  } else if (format === "claude") {
    finish = data["stop_reason"];
    refusal = finish === "refusal";
  } else {
    const choices = Array.isArray(data["choices"]) ? data["choices"] : [];
    const first = choices[0] as { finish_reason?: unknown; message?: { refusal?: unknown } } | undefined;
    finish = first?.finish_reason;
    refusal = Boolean(first?.message?.refusal);
  }
  if (refusal || ["content_filter", "SAFETY", "RECITATION", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII"].includes(String(finish))) throw new InferenceContractError("refusal", "The AI service declined this request.");
  if (["length", "MAX_TOKENS", "max_tokens"].includes(String(finish))) return "truncated";
  if (["stop", "STOP", "end_turn", "stop_sequence"].includes(String(finish))) return "complete";
  throw new InferenceContractError("protocol", "The AI service did not confirm a complete answer.");
}