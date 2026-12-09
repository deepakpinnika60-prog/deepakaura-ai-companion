/** Provider-neutral inference contracts. No credentials, SDKs or model-specific prompts. */
export class InferenceContractError extends Error {
  constructor(public readonly code: "input" | "protocol" | "refusal" | "truncated", message: string) {
    super(message);
    this.name = "InferenceContractError";
  }
}

export type InferenceEvent = { text: string; finish: string | null; done: boolean };
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

export function validateInferenceInput(messages: { role: string; content: unknown }[], maxTokens: number) {
  if (!Number.isSafeInteger(maxTokens) || maxTokens <= 0 || !Array.isArray(messages) || !messages.length) {
    throw new InferenceContractError("input", "A valid message and output budget are required.");
  }
  let hasUserInput = false;
  for (const message of messages) {
    if (!record(message) || !["system", "user", "assistant"].includes(message.role)) {
      throw new InferenceContractError("input", "Invalid conversation message.");
    }
    const content = message.content;
    if (typeof content !== "string" && !Array.isArray(content)) throw new InferenceContractError("input", "Invalid message content.");
    if (Array.isArray(content)) {
      for (const part of content) {
        if (!record(part) || (part["type"] !== "text" && part["type"] !== "image_url" && part["type"] !== "image")) {
          throw new InferenceContractError("input", "Unsupported message content.");
        }
        if (part["type"] === "text" && typeof part["text"] !== "string") throw new InferenceContractError("input", "Invalid text content.");
        if (part["type"] === "image_url" && (!record(part["image_url"]) || typeof part["image_url"]["url"] !== "string" || !part["image_url"]["url"].trim())) {
          throw new InferenceContractError("input", "Invalid image content.");
        }
        if (part["type"] === "image") throw new InferenceContractError("input", "Use OpenAI-compatible image_url content.");
      }
    }
    if (message.role === "user" && (typeof content === "string" ? content.trim().length > 0 : content.some(part => record(part) && (part["type"] === "image_url" || (typeof part["text"] === "string" && part["text"].trim().length > 0))))) hasUserInput = true;
  }
  if (!hasUserInput) throw new InferenceContractError("input", "Please enter a message before sending.");
}

function decodeEvent(data: string): InferenceEvent {
  if (data.trim() === "[DONE]") return { text: "", finish: null, done: true };
  let value: unknown;
  try { value = JSON.parse(data); } catch { throw new InferenceContractError("protocol", "The AI service sent an invalid stream."); }
  if (!record(value) || value["error"]) throw new InferenceContractError("protocol", "The AI service interrupted its response.");
  if (!Array.isArray(value["choices"])) throw new InferenceContractError("protocol", "The AI service sent an invalid response.");
  // OpenAI-compatible usage-only events have an empty choices array.
  if (!value["choices"].length) return { text: "", finish: null, done: false };
  const choice = value["choices"][0];
  if (!record(choice)) throw new InferenceContractError("protocol", "The AI service sent an invalid choice.");
  const delta = choice["delta"];
  if (delta !== undefined && !record(delta)) throw new InferenceContractError("protocol", "The AI service sent an invalid delta.");
  const finish = choice["finish_reason"] ?? null;
  if (finish !== null && typeof finish !== "string") throw new InferenceContractError("protocol", "The AI service sent an invalid finish status.");
  if (finish === "content_filter" || (record(delta) && typeof delta["refusal"] === "string" && delta["refusal"].trim())) {
    throw new InferenceContractError("refusal", "The AI service declined this request. No alternate provider was used to bypass its decision.");
  }
  if (finish !== null && !["stop", "length"].includes(finish)) throw new InferenceContractError("protocol", "The AI service requested an unsupported response action.");
  const text = record(delta) ? delta["content"] ?? "" : "";
  if (typeof text !== "string") throw new InferenceContractError("protocol", "The AI service sent unsupported response content.");
  if (record(delta) && (delta["tool_calls"] || delta["function_call"])) throw new InferenceContractError("protocol", "The AI service requested an unsupported tool action.");
  return { text, finish, done: false };
}

/** Incremental SSE parsing, including fragmented UTF-8, CRLF, multiline data and EOF dispatch. */
export async function* readInferenceEvents(reader: ReadableStreamDefaultReader<Uint8Array>): AsyncGenerator<InferenceEvent> {
  const decoder = new TextDecoder();
  let buffer = "", data: string[] = [], finished = false, eof = false;
  while (!eof) {
    const chunk = await reader.read();
    eof = chunk.done;
    buffer += eof ? decoder.decode() : decoder.decode(chunk.value, { stream: true });
    // A bounded unfinished line/event prevents an upstream from accumulating unbounded memory.
    if (buffer.length + data.reduce((n, line) => n + line.length, 0) > 1_048_576) throw new InferenceContractError("protocol", "The AI service sent an oversized stream event.");
    for (;;) {
      const boundary = buffer.search(/[\r\n]/);
      if (boundary < 0 || (!eof && boundary === buffer.length - 1 && buffer[boundary] === "\r")) break;
      const line = buffer.slice(0, boundary);
      const width = buffer.slice(boundary, boundary + 2) === "\r\n" ? 2 : 1;
      buffer = buffer.slice(boundary + width);
      if (line === "") {
        if (!data.length) continue;
        const event = decodeEvent(data.join("\n")); data = [];
        if (event.finish) finished = true;
        yield event;
        if (event.done) return;
      } else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
      else if (line === "data") data.push("");
    }
  }
  if (buffer.startsWith("data:")) data.push(buffer.slice(5).replace(/^ /, ""));
  if (data.length) {
    const event = decodeEvent(data.join("\n"));
    if (event.finish) finished = true;
    yield event;
    if (event.done) return;
  }
  if (!finished) throw new InferenceContractError("protocol", "Response interrupted. The partial answer is incomplete.");
}

export function inferenceCooldownKey(tier: string, provider: string, model: string, coding = false) {
  return `${tier}:${provider}:${coding ? "coder" : "chat"}:${model}`;
}