import { authHeaders } from "./authHeaders";
import { ndjsonParser } from "./chatArtifacts";
import { appFromAnswer } from "./auraApps";
import { checkAppRuntime } from "./appRuntime";
import { parseAppTests, type AppTestSuiteType } from "./appEvaluation";
import type { AppState } from "./auraApps";
export async function generateApp(
  prompt: string,
  signal: AbortSignal,
  onStatus: (text: string) => void,
  previous?: { title: string; content: string },
  state: AppState = {},
) {
  let current = previous;
  let request = prompt;
  let tests: AppTestSuiteType | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const generated = await requestApp(request, signal, onStatus, current);
    const artifact = generated.artifact;
    tests ??= generated.tests;
    if (!tests?.length) throw new Error("The app response did not include workflow tests. Nothing was saved.");
    onStatus("Testing workflows, saved data and phone/desktop layout…");
    const check = await checkAppRuntime(artifact.content, signal, state, tests);
    if (!check.errors.length) return artifact;
    if (attempt === 1) throw new Error("The app still has startup errors after repair. Your existing app has not changed.");
    onStatus("Repairing detected app errors…");
    current = { title: artifact.name, content: artifact.content };
    request = `${prompt}\nFix these observed workflow/runtime defects, preserving all requested behavior and storage keys: ${check.errors.join("; ")}. The original acceptance tests are immutable: ${JSON.stringify(tests)}. Do not remove tests, change expected values or implement hidden test-specific behavior. Return the complete corrected HTML app.`;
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
  const evaluation: { tests: AppTestSuiteType | null } = { tests: null };
  const parser = ndjsonParser((event) => {
    if (event.type === "delta" && event.text) answer += event.text;
    if (event.type === "status" && event.text) onStatus(event.text);
    if (event.type === "error") failure = event.error ?? event.text ?? "App generation failed.";
    if (event.type === "done") finished = true;
    if (event.type === "app-tests") {
      evaluation.tests = parseAppTests(event.tests);
      if (!evaluation.tests?.length) failure = "The app workflow tests were invalid.";
    }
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
  return { artifact: appFromAnswer(answer), tests: evaluation.tests };
}
