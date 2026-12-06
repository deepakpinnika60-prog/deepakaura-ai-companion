import { afterEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ runtime: vi.fn() }));
vi.mock("./appRuntime", () => ({ checkAppRuntime: mocks.runtime }));
import { generateApp } from "./auraAppGeneration";
vi.mock("./authHeaders", () => ({ authHeaders: async () => ({}) }));
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
const answer = "```html app.html\n<html><head></head><body><button>Play</button></body></html>\n```";
const stream = (done = true) => new Response(JSON.stringify({ type: "delta", text: answer }) + "\n" + (done ? '{"type":"done"}\n' : ""));
describe("app generation before save", () => {
  it("repairs observed startup errors once before returning a runnable app", async () => {
    const request = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => stream()); vi.stubGlobal("fetch", request);
    mocks.runtime.mockResolvedValueOnce({ errors: ["handler is not defined"] }).mockResolvedValueOnce({ errors: [] });
    const app = await generateApp("build a game", new AbortController().signal, () => {});
    expect(app.content).toContain("<button>Play</button>"); expect(request).toHaveBeenCalledTimes(2);
    expect(String(request.mock.calls.at(-1)?.[1]?.body)).toContain("handler is not defined");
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
});