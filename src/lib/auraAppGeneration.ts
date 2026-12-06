import { authHeaders } from "./authHeaders";
import { ndjsonParser } from "./chatArtifacts";
import { appFromAnswer } from "./auraApps";
export async function generateApp(
  prompt: string,
  signal: AbortSignal,
  onStatus: (text: string) => void,
  previous?: { title: string; content: string },
) {
  const messages = previous
    ? [
        { role: "user", content: `Create an interactive app called ${previous.title}` },
        { role: "assistant", content: "```html app.html\n" + previous.content + "\n```" },
        {
          role: "user",
          content: `Update this working interactive app: ${prompt}. Preserve its existing functionality and localStorage keys. Return the complete updated HTML app.`,
        },
      ]
    : [{ role: "user", content: `Build a complete working interactive app: ${prompt}` }];
  const response = await fetch("/api/jarvis-chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({ messages, stream: true, grounding: false, auraModel: "AURA Lite", appBuild: true }),
    signal,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? "App generation is unavailable.");
  }
  if (!response.body) throw new Error("No app response received.");
  let answer = "",
    failure = "";
  const parser = ndjsonParser((event) => {
    if (event.type === "delta" && event.text) answer += event.text;
    if (event.type === "status" && event.text) onStatus(event.text);
    if (event.type === "error") failure = event.error ?? event.text ?? "App generation failed.";
  });
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      parser.push(decoder.decode(chunk.value, { stream: true }));
    }
    parser.push(decoder.decode());
    parser.finish();
  } finally {
    reader.releaseLock();
  }
  if (failure) throw new Error(failure);
  return appFromAnswer(answer);
}
