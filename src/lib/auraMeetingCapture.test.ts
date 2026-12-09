import { describe, expect, it, vi } from "vitest";
import { AuraTranscriptQueue } from "./auraMeetingCapture";
const audio = new Blob(["recorded audio"]);
describe("ordered multilingual meeting transcription", () => {
  it("keeps Telugu and code-mixed sentences intact and in recording order", async () => {
    const text = vi.fn();
    const transcribe = vi.fn().mockResolvedValueOnce("రేపు meeting పెట్టుకుందాం").mockResolvedValueOnce("Please prepare the budget");
    const queue = new AuraTranscriptQueue(transcribe, text, vi.fn());
    queue.push(audio); queue.push(audio); await queue.drain();
    expect(text.mock.calls.map(call => call[0])).toEqual(["రేపు meeting పెట్టుకుందాం", "Please prepare the budget"]);
  });
  it("does not invent transcript lines for silence or blank engine output", async () => {
    const text = vi.fn(); const queue = new AuraTranscriptQueue(async () => " \n ", text, vi.fn());
    queue.push(audio); await queue.drain(); expect(text).not.toHaveBeenCalled();
  });
  it("drain waits for the last sentence before notes can be requested", async () => {
    let release: ((text: string) => void) | undefined;
    const text = vi.fn(); const queue = new AuraTranscriptQueue(() => new Promise(resolve => { release = resolve; }), text, vi.fn());
    queue.push(audio); const complete = vi.fn(); const stopped = queue.drain().then(complete);
    await vi.waitFor(() => expect(release).toBeTypeOf("function"));
    expect(complete).not.toHaveBeenCalled(); release?.("Final decision"); await stopped;
    expect(text).toHaveBeenCalledWith("Final decision"); expect(complete).toHaveBeenCalledOnce();
  });
  it("cancellation discards late replies even when an adapter ignores abort", async () => {
    let release: ((text: string) => void) | undefined;
    const text = vi.fn(), error = vi.fn(); const queue = new AuraTranscriptQueue(() => new Promise(resolve => { release = resolve; }), text, error);
    queue.push(audio); await vi.waitFor(() => expect(release).toBeTypeOf("function"));
    queue.cancel(); await queue.drain(); release?.("late transcript"); await Promise.resolve();
    expect(text).not.toHaveBeenCalled(); expect(error).not.toHaveBeenCalled();
  });
  it("does not silently drop an unbounded queue on slow networks", async () => {
    const error = vi.fn(), text = vi.fn(); const queue = new AuraTranscriptQueue(() => new Promise(() => {}), text, error);
    for (let index=0; index<5; index++) queue.push(audio);
    await expect(queue.drain()).rejects.toThrow("falling behind"); expect(error).toHaveBeenCalledOnce(); expect(text).not.toHaveBeenCalled();
  });
  it("network failure prevents a successful finish but keeps earlier completed lines", async () => {
    const text = vi.fn(), error = vi.fn();
    const transcribe = vi.fn().mockResolvedValueOnce("Saved sentence").mockRejectedValueOnce(new Error("offline"));
    const queue = new AuraTranscriptQueue(transcribe, text, error); queue.push(audio); queue.push(audio);
    await expect(queue.drain()).rejects.toThrow("offline"); expect(text).toHaveBeenCalledExactlyOnceWith("Saved sentence"); expect(error).toHaveBeenCalledOnce();
  });
});