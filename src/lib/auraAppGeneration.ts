import { authHeaders } from "./authHeaders";
import { ndjsonParser } from "./chatArtifacts";
import { appFromAnswer } from "./auraApps";
import { checkAppRuntime } from "./appRuntime";
export async function generateApp(
  prompt: string,
  signal: AbortSignal,
  onStatus: (text: string) => void,
  previous?: { title: string; content: string },
) {
  let current = previous;
  let request = prompt;
  for (let attempt = 0; attempt < 2; attempt++) {
    const artifact = await requestApp(request, signal, onStatus, current);
    onStatus("Testing app startup and phone layout…");
    const check = await checkAppRuntime(artifact.content, signal);
    if (!check.errors.length) return artifact;
    if (attempt === 1) throw new Error("The app still has startup errors after repair. Your existing app has not changed.");
    onStatus("Repairing detected app errors…");
    current = { title: artifact.name, content: artifact.content };
    request = `${prompt}\nFix these observed startup defects, preserving all requested behavior and storage keys: ${check.errors.join("; ")}. Return the complete corrected HTML app.`;
  }
  throw new Error("App verification did not finish.");
}

async function requestApp(
  prompt: string, signal: AbortSignal, onStatus: (text: string) => void,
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
    failure = "", finished = false;
  const parser = ndjsonParser((event) => {
    if (event.type === "delta" && event.text) answer += event.text;
    if (event.type === "status" && event.text) onStatus(event.text);
    if (event.type === "error") failure = event.error ?? event.text ?? "App generation failed.";
    if (event.type === "done") finished = true;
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
  if (!finished) throw new Error("App generation was interrupted. Nothing was saved.");
  return appFromAnswer(answer);
}
