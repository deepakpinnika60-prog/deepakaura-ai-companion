import { afterEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ runtime: vi.fn() }));
vi.mock("./appRuntime", () => ({ checkAppRuntime: mocks.runtime }));
import { generateApp } from "./auraAppGeneration";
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
  it("never returns broken code after its bounded repair still fails", async () => {
    const request = vi.fn(async () => stream()); vi.stubGlobal("fetch", request);
    mocks.runtime.mockResolvedValue({ errors: ["failed"] });
    await expect(generateApp("build an app", new AbortController().signal, () => {})).rejects.toThrow("existing app has not changed");
    expect(request).toHaveBeenCalledTimes(2);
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