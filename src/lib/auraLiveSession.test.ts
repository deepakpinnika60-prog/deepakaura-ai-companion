import { afterEach, describe, expect, it, vi } from "vitest";
import { AuraLiveSession } from "./auraLive";
import { LIVE_TIMING } from "./auraLiveControl";

vi.mock("@/lib/authHeaders", () => ({ authHeaders: async () => ({}) }));

class Socket {
  static OPEN = 1;
  static instances: Socket[] = [];
  readyState = 1;
  sent: unknown[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => Promise<void>) | null = null;
  onclose: ((e: { code: number; reason: string }) => void) | null = null;
  constructor() { Socket.instances.push(this); }
  send(text: string) { this.sent.push(JSON.parse(text)); }
  close(code = 1000, reason = "") { this.readyState = 3; this.onclose?.({ code, reason }); }
  async receive(message: unknown) { await this.onmessage?.({ data: JSON.stringify(message) }); }
}
class Audio {
  state = "running";
  currentTime = 1;
  sampleRate = 16000;
  destination = {};
  audioWorklet = { addModule: async () => {} };
  createGain() { return { connect() {}, gain: { value: 1, setTargetAtTime() {}, cancelScheduledValues() {}, setValueAtTime() {} } }; }
  createAnalyser() { return { connect() {}, fftSize: 256 }; }
  createMediaStreamSource() { return { connect() {} }; }
  async resume() {}
  async close() { this.state = "closed"; }
}
function harness() {
  vi.useFakeTimers(); Socket.instances = [];
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("AudioContext", Audio);
  vi.stubGlobal("AudioWorkletNode", class { port = { onmessage: null }; connect() {} disconnect() {} });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ token: "test-token", sessionTicket: "signed-test-receipt", resumed: false })));
  const stop = vi.fn();
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: async () => ({ getTracks: () => [{ stop }], getAudioTracks: () => [{ enabled: true }] }) } });
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const turns = vi.fn(), error = vi.fn(), state = vi.fn();
  const session = new AuraLiveSession(() => ({}), { onState: state, onError: error, onTurn: turns, onUserText: vi.fn(), onAuraText: vi.fn() });
  return { session, turns, error, state, stop };
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("Live runtime lifecycle under adversarial transport", () => {
  it("saves late multilingual transcripts once and stops resources on End", async () => {
    const h = harness(); await h.session.start();
    const socket = Socket.instances[0]; if (!socket) throw new Error("Missing socket");
    await socket.receive({ setupComplete: {} });
    await socket.receive({ serverContent: { inputTranscription: { text: "తెలుగులో చెప్పు" } } });
    await socket.receive({ serverContent: { outputTranscription: { text: "ఇది " }, turnComplete: true } });
    await socket.receive({ serverContent: { outputTranscription: { text: "సమాధానం" } } });
    await socket.receive({ serverContent: { inputTranscription: { text: "next" } } });
    expect(h.turns).toHaveBeenCalledWith("తెలుగులో చెప్పు", "ఇది సమాధానం");
    h.session.close(); h.session.close();
    expect(h.stop).toHaveBeenCalledOnce();
    expect(h.turns).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("ignores malformed messages and gates video by explicit consent", async () => {
    const h = harness(); await h.session.start();
    const socket = Socket.instances[0]; if (!socket) throw new Error("Missing socket");
    await socket.receive({ setupComplete: {} });
    await socket.onmessage?.({ data: "malformed" });
    for (const malformed of [null, [], {serverContent: null}, {serverContent: {modelTurn: {parts: [null]}}}, {toolCall: {functionCalls: "invalid"}}]) await socket.receive(malformed);
    h.session.sendFrame("frame"); expect(socket.sent).toHaveLength(0);
    h.session.setVideoAvailable(true); h.session.sendFrame("frame");
    expect(socket.sent).toEqual([{ realtimeInput: { video: { data: "frame", mimeType: "image/jpeg" } } }]);
    h.session.setVideoAvailable(false); h.session.sendFrame("frame"); expect(socket.sent).toHaveLength(1);
    h.session.close();
  });
  it("uses silent tool response scheduling at the protocol level", async () => {
    const h = harness(); await h.session.start();
    const socket = Socket.instances[0]; if (!socket) throw new Error("Missing socket");
    await socket.receive({ setupComplete: {} });
    await socket.receive({ toolCall: { functionCalls: [{id: "tool-1", name: "stay_quiet"}] } });
    expect(socket.sent).toContainEqual({toolResponse: {functionResponses: [{id: "tool-1", name: "stay_quiet", scheduling: "SILENT", response: {result: "ok"}}]}});
    h.session.close();
  });
  it("does not reconnect after the user ends a disconnected call", async () => {
    const h = harness(); await h.session.start();
    const socket = Socket.instances[0]; if (!socket) throw new Error("Missing socket");
    await socket.receive({setupComplete: {}}); socket.close(1006);
    h.session.close(); await vi.advanceTimersByTimeAsync(40000);
    expect(Socket.instances).toHaveLength(1);
    expect(h.error).not.toHaveBeenCalled();
  });
  it("tries each credential once on socket quota denial, then releases resources", async () => {
    const h = harness(); await h.session.start();
    const socket = Socket.instances[0]; if (!socket) throw new Error("Missing socket");
    socket.close(1011, "You exceeded your current quota");
    await vi.advanceTimersByTimeAsync(0);
    Socket.instances[1]?.close(1011, "RESOURCE_EXHAUSTED");
    await vi.advanceTimersByTimeAsync(0);
    Socket.instances[2]?.close(1011, "rate limit");
    await vi.advanceTimersByTimeAsync(40000);
    expect(Socket.instances).toHaveLength(3);
    expect(h.error).toHaveBeenCalledOnce();
    expect(h.stop).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
  it("carries the signed receipt on pre-handle recovery without charging another session", async () => {
    const h = harness(); await h.session.start();
    Socket.instances[0]?.close(1006);
    await vi.advanceTimersByTimeAsync(1000);
    const calls = vi.mocked(fetch).mock.calls;
    const body = JSON.parse(String(calls[1]?.[1]?.body)) as Record<string, unknown>;
    expect(body["sessionTicket"]).toBe("signed-test-receipt");
    expect(body["failover"]).toBe(false);
    h.session.close();
  });
  it("rejects bad audio without crashing and ignores late responses after End", async () => {
    const h = harness(); await h.session.start();
    const socket = Socket.instances[0]; if (!socket) throw new Error("Missing socket");
    await socket.receive({ setupComplete: {} });
    await socket.receive({ serverContent: { modelTurn: { parts: [{ inlineData: { data: "not-base64!", mimeType: "audio/pcm" } }] } } });
    h.session.close();
    await socket.receive({ serverContent: { outputTranscription: { text: "must not appear" } } });
    expect(h.error).not.toHaveBeenCalled();
    expect(h.stop).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
  it("fails setup deterministically instead of connecting forever", async () => {
    const h = harness(); await h.session.start();
    await vi.advanceTimersByTimeAsync(LIVE_TIMING.setupMs + 40000);
    expect(h.error).toHaveBeenCalledOnce();
    expect(h.stop).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});
describe("Live product tools (Sky Cloud)", () => {
  it("answers each product tool when its handler settles and keeps guidance tools silent", async () => {
    harness();
    let release: (v: { response: Record<string, unknown> }) => void = () => {};
    const tool = vi.fn((name: string) => name === "act" ? new Promise<{ response: Record<string, unknown> }>((r) => { release = r; }) : { response: { result: "shown" }, silent: true });
    const interrupted = vi.fn(), granted = vi.fn();
    const session = new AuraLiveSession(() => ({ surface: "skycloud" }), { onState: vi.fn(), onError: vi.fn(), onTurn: vi.fn(), onUserText: vi.fn(), onAuraText: vi.fn(), onTool: tool, onInterrupted: interrupted, onSession: granted });
    await session.start();
    expect(granted).toHaveBeenCalledWith({ drive: false });
    const socket = Socket.instances[0]; if (!socket) throw new Error("Missing socket");
    await socket.receive({ setupComplete: {} });
    await socket.receive({ toolCall: { functionCalls: [
      { id: "1", name: "point", args: { x: 500, y: 200, label: "Save" } },
      { id: "2", name: "start_guidance", args: { task: "export" } },
      { id: "3", name: "act", args: { action: "click", x: 1, y: 2 } },
    ] } });
    await vi.advanceTimersByTimeAsync(0);
    expect(tool).toHaveBeenCalledWith("point", { x: 500, y: 200, label: "Save" });
    expect(socket.sent).toContainEqual({ toolResponse: { functionResponses: [{ id: "2", name: "start_guidance", scheduling: "SILENT", response: { result: "ok" } }] } });
    expect(socket.sent).toContainEqual({ toolResponse: { functionResponses: [{ id: "1", name: "point", scheduling: "SILENT", response: { result: "shown" } }] } });
    expect(socket.sent.some((m) => JSON.stringify(m).includes('"id":"3"'))).toBe(false);
    release({ response: { result: "done" } });
    await vi.advanceTimersByTimeAsync(0);
    expect(socket.sent).toContainEqual({ toolResponse: { functionResponses: [{ id: "3", name: "act", response: { result: "done" } }] } });
    await socket.receive({ serverContent: { interrupted: true } });
    expect(interrupted).toHaveBeenCalledOnce();
    session.sendNote("mode");
    expect(socket.sent).toContainEqual({ realtimeInput: { text: "mode" } });
    session.close();
  });
  it("drops a tool answer that arrives after the session ended", async () => {
    harness();
    let release: (v: { response: Record<string, unknown> }) => void = () => {};
    const session = new AuraLiveSession(() => ({}), { onState: vi.fn(), onError: vi.fn(), onTurn: vi.fn(), onUserText: vi.fn(), onAuraText: vi.fn(), onTool: () => new Promise((r) => { release = r; }) });
    await session.start();
    const socket = Socket.instances[0]; if (!socket) throw new Error("Missing socket");
    await socket.receive({ setupComplete: {} });
    await socket.receive({ toolCall: { functionCalls: [{ id: "9", name: "act", args: {} }] } });
    session.close();
    release({ response: { result: "done" } });
    await vi.advanceTimersByTimeAsync(0);
    expect(socket.sent).toEqual([{ setup: {} }].filter(() => false));
  });
});
