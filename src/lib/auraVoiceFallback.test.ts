import { afterEach, describe, expect, it, vi } from "vitest";
import { AuraVoiceFallback } from "./auraVoiceFallback";
vi.mock("./authHeaders", () => ({ authHeaders: async () => ({ Authorization: "Bearer test-session" }) }));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function harness() {
  const turn = vi.fn(), error = vi.fn(), state = vi.fn(), userText = vi.fn();
  const session = new AuraVoiceFallback(() => ({ persona: "friday", history: [{ role: "user", content: "Earlier conversation" }] }), { onState: state, onError: error, onTurn: turn, onUserText: userText, onAuraText: vi.fn() });
  vi.stubGlobal("speechSynthesis", { cancel: vi.fn(), speak: (utterance: { onend: () => void }) => utterance.onend() });
  vi.stubGlobal("SpeechSynthesisUtterance", class { onend = () => {}; onerror = () => {}; constructor(public text: string) {} });
  return { session, turn, error, state, userText };
}
describe("independent audio-only fallback", () => {
  it.each(["తెలుగులో అంతరిక్షం గురించి చెప్పు", "Compare two energy sources", "Telugu lo explain chey", "¿Qué significa esto?"])("preserves arbitrary speech and conversation: %s", async text => {
    const h = harness();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ text })).mockResolvedValueOnce(Response.json({ reply: "A grounded answer" })).mockResolvedValueOnce(new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", fetcher);
    await h.session.answer(new Blob(["recorded-audio"], { type: "audio/webm" }));
    expect(fetcher.mock.calls.map(call => call[0])).toEqual(["/api/stt", "/api/jarvis-chat", "/api/tts"]);
    expect(h.turn).toHaveBeenCalledExactlyOnceWith(text, "A grounded answer");
    expect(h.error).not.toHaveBeenCalled();
    const request = JSON.parse(String(fetcher.mock.calls[1]?.[1]?.body)) as { voice: boolean; messages: { content: string }[] };
    expect(request.voice).toBe(true);
    expect(request.messages.at(-1)?.content).toBe(text);
    h.session.close();
  });
  it("silence never calls the chatbot or fabricates a transcript", async () => {
    const h = harness(); const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ text: "" }));
    vi.stubGlobal("fetch", fetcher); await h.session.answer(new Blob(["silence"]));
    expect(fetcher).toHaveBeenCalledOnce(); expect(h.turn).not.toHaveBeenCalled(); h.session.close();
  });
  it("a transcription failure ends safely without inventing an answer", async () => {
    const h = harness(); const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ error: "unavailable" }, { status: 503 }));
    vi.stubGlobal("fetch", fetcher); await h.session.answer(new Blob(["audio"]));
    expect(h.error).toHaveBeenCalledExactlyOnceWith("unavailable"); expect(h.turn).not.toHaveBeenCalled();
    expect(h.state).toHaveBeenLastCalledWith("error");
  });
  it("End aborts pending speech and discards late replies", async () => {
    const h = harness(); let release: ((response: Response) => void) | undefined;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(resolve => { release = resolve; })));
    const pending = h.session.answer(new Blob(["audio"]));
    await Promise.resolve(); h.session.close();
    release?.(Response.json({ text: "late speech" })); await pending;
    expect(h.turn).not.toHaveBeenCalled(); expect(h.userText).not.toHaveBeenCalled();
  });
  it("talking over AURA keeps the user's words: the next recording starts as speech", () => {
    const h = harness();
    vi.stubGlobal("MediaRecorder", class { static isTypeSupported() { return true; } state = "inactive"; mimeType = "audio/webm"; ondataavailable = () => {}; onstop = () => {}; onerror = () => {}; start() { this.state = "recording"; } stop() { this.state = "inactive"; } });
    const inner = h.session as unknown as { stream: object; bargedAt: number | null; voiced: boolean; listen: () => void };
    inner.stream = { getTracks: () => [], getAudioTracks: () => [] };
    inner.bargedAt = performance.now();
    inner.listen();
    expect(inner.voiced).toBe(true);
    inner.bargedAt = null;
    (h.session as unknown as { recorder: null }).recorder = null;
    inner.listen();
    expect(inner.voiced).toBe(false);
    h.session.close();
  });
  it.each([{ now: 0, barge: null, voiced: false }, { now: 100, barge: null, voiced: false }, { now: 100, barge: 0, voiced: true }, { now: 2000, barge: 100, voiced: false }, { now: 100, barge: 200, voiced: false }])("consumes only real recent interruption state: %j", ({ now, barge, voiced }) => {
    const h = harness();
    vi.spyOn(performance, "now").mockReturnValue(now);
    vi.stubGlobal("MediaRecorder", class { static isTypeSupported() { return true; } state = "inactive"; mimeType = "audio/webm"; start() { this.state = "recording"; } stop() { this.state = "inactive"; } });
    const inner = h.session as unknown as { stream: object; bargedAt: number | null; voiced: boolean; listen: () => void };
    inner.stream = { getTracks: () => [], getAudioTracks: () => [] };
    inner.bargedAt = barge; inner.listen();
    expect(inner.voiced).toBe(voiced);
    expect(inner.bargedAt).toBeNull();
    inner.listen(); expect(inner.voiced).toBe(false);
    h.session.close();
  });
});
