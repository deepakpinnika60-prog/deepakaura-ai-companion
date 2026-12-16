import { authHeaders } from "./authHeaders";
import { ndjsonParser } from "./chatArtifacts";
import { appFromAnswer } from "./auraApps";
import { checkAppRuntime } from "./appRuntime";
import { parseAppTests, type AppTestSuiteType } from "./appEvaluation";
import type { AppState } from "./auraApps";

/** A failure that stops the app from opening or fitting the screen; such an app is never saved. */
export function blocksApp(error: string): boolean {
  return /\bstartup: |rendered no visible content|overflows a \d+px screen/.test(error);
}

export type BuiltApp = ReturnType<typeof appFromAnswer> & {
  /** Automatic checks that still did not pass. The app opens and fits the screen, so it is delivered with these named, never hidden. */
  issues: string[];
  repaired: boolean;
};

/**
 * Plan → build → check → one repair. An app that does not open is never returned. An app that opens but
 * still misses a workflow check after the repair is returned with those checks listed: the checks are
 * written by a model too, and discarding a working app over one wrong expectation left users with nothing.
 */
export async function generateApp(
  prompt: string,
  signal: AbortSignal,
  onStatus: (text: string) => void,
  previous?: { title: string; content: string },
  state: AppState = {},
): Promise<BuiltApp> {
  const first = await requestApp(prompt, signal, onStatus, previous);
  const tests = first.tests;
  if (!tests?.length) throw new Error("The app response did not include workflow tests. Nothing was saved.");
  onStatus("Testing workflows, saved data and phone/desktop layout…");
  const firstCheck = await checkAppRuntime(first.artifact.content, signal, state, tests);
  if (!firstCheck.errors.length) return { ...first.artifact, issues: [], repaired: false };

  onStatus("Repairing detected app errors…");
  const usable = !firstCheck.errors.some(blocksApp);
  const request = `${prompt}\nFix these observed workflow/runtime defects, preserving all requested behavior and storage keys: ${firstCheck.errors.join("; ")}. The original acceptance tests are immutable: ${JSON.stringify(tests)}. Do not remove tests, change expected values or implement hidden test-specific behavior. Return the complete corrected HTML app.`;
  let repaired: Awaited<ReturnType<typeof requestApp>>;
  try {
    repaired = await requestApp(request, signal, onStatus, { title: first.artifact.name, content: first.artifact.content }, tests);
  } catch (error) {
    // The repair itself could not run: keep the first build when it opens, otherwise report why nothing was saved.
    if (signal.aborted || !usable) throw error;
    return { ...first.artifact, issues: firstCheck.errors, repaired: false };
  }
  onStatus("Testing the repaired app…");
  const check = await checkAppRuntime(repaired.artifact.content, signal, state, tests);
  if (!check.errors.length) return { ...repaired.artifact, issues: [], repaired: true };
  if (!check.errors.some(blocksApp)) return { ...repaired.artifact, issues: check.errors, repaired: true };
  if (usable) return { ...first.artifact, issues: firstCheck.errors, repaired: false };
  throw new Error("The app still has startup errors after repair. Your existing app has not changed.");
}

export type BuildReport = {
  kind: "new" | "update";
  outcome: "ok" | "issues" | "failed" | "stopped";
  durationMs: number;
  repaired: boolean;
  issues: number;
  promptChars: number;
  appChars: number;
  error?: string;
};

/** Runs one build and reports its result (never the request text or the app) for the owner's build history. Reporting can never fail the build. */
export async function trackedBuild(
  kind: BuildReport["kind"],
  prompt: string,
  signal: AbortSignal,
  report: (entry: BuildReport) => unknown,
  run: () => Promise<BuiltApp>,
): Promise<BuiltApp> {
  const started = Date.now();
  const send = (entry: Omit<BuildReport, "kind" | "durationMs" | "promptChars">) => {
    try { void Promise.resolve(report({ kind, durationMs: Date.now() - started, promptChars: prompt.length, ...entry })).catch(() => {}); } catch { /* history is best effort */ }
  };
  try {
    const app = await run();
    send({ outcome: app.issues.length ? "issues" : "ok", repaired: app.repaired, issues: app.issues.length, appChars: app.content.length });
    return app;
  } catch (error) {
    send({ outcome: signal.aborted ? "stopped" : "failed", repaired: false, issues: 0, appChars: 0, ...(signal.aborted ? {} : { error: (error instanceof Error ? error.message : "Unknown error").slice(0, 300) }) });
    throw error;
  }
}

async function requestApp(
  prompt: string, signal: AbortSignal, onStatus: (text: string) => void,
  previous?: { title: string; content: string },
  /** Tests fixed by the first plan; sending them back makes the server repair without planning again. */
  fixedTests?: AppTestSuiteType,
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
    body: JSON.stringify({ messages, stream: true, grounding: false, auraModel: "AURA Lite", appBuild: true, ...(fixedTests?.length ? { appTests: fixedTests } : {}) }),
    signal,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? "App generation is unavailable.");
  }
  if (!response.body) throw new Error("No app response received.");
  let answer = "",
    failure = "", finished = false;
  const evaluation: { tests: AppTestSuiteType | null } = { tests: fixedTests ?? null };
  const parser = ndjsonParser((event) => {
    if (event.type === "delta" && event.text) answer += event.text;
    if (event.type === "status" && event.text) onStatus(event.text);
    if (event.type === "error") failure = event.error ?? event.text ?? "App generation failed.";
    if (event.type === "done") finished = true;
    // The first plan's tests stay in force; a later round can never replace or weaken them.
    if (event.type === "app-tests" && !fixedTests) {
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
