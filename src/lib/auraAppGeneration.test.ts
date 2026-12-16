import { afterEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ runtime: vi.fn() }));
vi.mock("./appRuntime", () => ({ checkAppRuntime: mocks.runtime }));
import { blocksApp, generateApp, trackedBuild } from "./auraAppGeneration";
vi.mock("./authHeaders", () => ({ authHeaders: async () => ({}) }));
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
const answer = "```html app.html\n<html><head></head><body><button>Play</button></body></html>\n```";
const tests = [{ name: "Play", steps: [{ action: "click", selector: "#play" }, { action: "text", selector: "#score", value: "1" }], reload: [], offline: false }];
const stream = (done = true, suite: unknown = tests) => new Response(JSON.stringify({ type: "app-tests", tests: suite }) + "\n" + JSON.stringify({ type: "delta", text: answer }) + "\n" + (done ? '{"type":"done"}\n' : ""));
describe("app generation before save", () => {
  it("repairs observed startup errors once before returning a runnable app", async () => {
    const request = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => stream()); vi.stubGlobal("fetch", request);
    mocks.runtime.mockResolvedValueOnce({ errors: ["handler is not defined"] }).mockResolvedValueOnce({ errors: [] });
    const app = await generateApp("build a game", new AbortController().signal, () => {});
    expect(app.content).toContain("<button>Play</button>"); expect(request).toHaveBeenCalledTimes(2);
    expect(String(request.mock.calls.at(-1)?.[1]?.body)).toContain("handler is not defined");
    expect(mocks.runtime.mock.calls.at(-1)?.[3]).toEqual(tests);
  });
  it("does not accept a disconnected stream as a finished app", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => stream(false)));
    await expect(generateApp("build an app", new AbortController().signal, () => {})).rejects.toThrow("interrupted");
    expect(mocks.runtime).not.toHaveBeenCalled();
  });
  it("never returns an app that does not open, even after its one repair", async () => {
    const request = vi.fn(async () => stream()); vi.stubGlobal("fetch", request);
    mocks.runtime.mockResolvedValue({ errors: ["360px startup: handler is not defined"] });
    await expect(generateApp("build an app", new AbortController().signal, () => {})).rejects.toThrow("existing app has not changed");
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("treats crashes, blank screens and overflow as blocking, and missed workflow checks as not", () => {
    expect(blocksApp("1280px startup: x is not defined")).toBe(true);
    expect(blocksApp("The app rendered no visible content.")).toBe(true);
    expect(blocksApp("The app overflows a 360px screen.")).toBe(true);
    expect(blocksApp("360px / Add expense: #total expected 150")).toBe(false);
  });
  it("delivers an app that opens but still misses a workflow check, and names the check", async () => {
    const request = vi.fn(async () => stream()); vi.stubGlobal("fetch", request);
    mocks.runtime.mockResolvedValue({ errors: ["360px / Play: #score expected 1"] });
    const app = await generateApp("build a game", new AbortController().signal, () => {});
    expect(app.content).toContain("<button>Play</button>");
    expect(app.issues).toEqual(["360px / Play: #score expected 1"]);
    expect(app.repaired).toBe(true);
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("keeps the first build when the repair request itself fails and the app opens", async () => {
    const request = vi.fn().mockResolvedValueOnce(stream()).mockResolvedValueOnce(new Response(JSON.stringify({ type: "error", error: "Response interrupted. Please retry; the partial answer is incomplete." }) + "\n"));
    vi.stubGlobal("fetch", request);
    mocks.runtime.mockResolvedValueOnce({ errors: ["1280px / Play: #score expected 1"] });
    const app = await generateApp("build a game", new AbortController().signal, () => {});
    expect(app.issues).toHaveLength(1); expect(app.repaired).toBe(false);
  });
  it("reports the repair failure when the first build does not open", async () => {
    const request = vi.fn().mockResolvedValueOnce(stream()).mockResolvedValueOnce(new Response(JSON.stringify({ type: "error", error: "Response interrupted." }) + "\n"));
    vi.stubGlobal("fetch", request);
    mocks.runtime.mockResolvedValueOnce({ errors: ["360px startup: boom"] });
    await expect(generateApp("build a game", new AbortController().signal, () => {})).rejects.toThrow("Response interrupted");
  });
  it("sends the first plan's tests back on the repair so the server does not plan again", async () => {
    const request = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => stream()); vi.stubGlobal("fetch", request);
    mocks.runtime.mockResolvedValueOnce({ errors: ["wrong score"] }).mockResolvedValueOnce({ errors: [] });
    await generateApp("make a game", new AbortController().signal, () => {});
    expect(JSON.parse(String(request.mock.calls[0]?.[1]?.body)).appTests).toBeUndefined();
    expect(JSON.parse(String(request.mock.calls[1]?.[1]?.body)).appTests).toEqual(tests);
  });
  it("records a build's result without the request text, and a failing recorder never fails the build", async () => {
    const entries: Record<string, unknown>[] = [];
    const app = { name: "a.html", content: "<html></html>", issues: ["x"], repaired: true } as never;
    await trackedBuild("new", "secret request", new AbortController().signal, (e) => { entries.push(e); throw new Error("down"); }, async () => app);
    expect(entries[0]).toMatchObject({ kind: "new", outcome: "issues", issues: 1, repaired: true, promptChars: 14, appChars: 13 });
    expect(JSON.stringify(entries)).not.toContain("secret request");
    await expect(trackedBuild("update", "p", new AbortController().signal, (e) => { entries.push(e); }, async () => { throw new Error("coding agent is unavailable"); })).rejects.toThrow("unavailable");
    expect(entries[1]).toMatchObject({ kind: "update", outcome: "failed", error: "coding agent is unavailable" });
  });
  it("keeps original acceptance tests when a repair attempts to weaken them", async () => {
    const request = vi.fn().mockResolvedValueOnce(stream()).mockResolvedValueOnce(stream(true, [{ name: "Weakened", steps: [{ action: "text", selector: "body", value: "Play" }] }]));
    vi.stubGlobal("fetch", request);
    mocks.runtime.mockResolvedValueOnce({ errors: ["wrong score"] }).mockResolvedValueOnce({ errors: [] });
    await generateApp("make a game", new AbortController().signal, () => {});
    expect(mocks.runtime.mock.calls[1]?.[3]).toEqual(tests);
  });
  it("rejects missing workflow tests", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => stream(true, [])));
    await expect(generateApp("build an app", new AbortController().signal, () => {})).rejects.toThrow("invalid");
    expect(mocks.runtime).not.toHaveBeenCalled();
  });
  it("checks revisions with the owner's existing device snapshot without modifying it", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => stream()));
    mocks.runtime.mockResolvedValue({ errors: [] });
    const snapshot = { ledger: "existing records" };
    await generateApp("improve a ledger", new AbortController().signal, () => {}, { title: "Ledger", content: "<html></html>" }, snapshot);
    expect(mocks.runtime.mock.calls[0]?.[2]).toEqual(snapshot);
    expect(snapshot).toEqual({ ledger: "existing records" });
  });
});