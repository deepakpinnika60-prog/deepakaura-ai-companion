import { describe, expect, it } from "vitest";
import { LIVE_TIMING, LiveTurnBuffer, VisualGuidance } from "./auraLiveControl";

describe("evidence-driven visual guidance", () => {
  it("waits for a settled changed frame and quiet user, not a repeating timer", () => {
    const guide = new VisualGuidance();
    guide.start(); guide.frame(100, true);
    expect(guide.poll(500, true, 0)).toBeNull();
    expect(guide.poll(1200, false, 0)).toBeNull();
    expect(guide.poll(1200, true, 1000)).toBeNull();
    expect(guide.poll(2000, true, 1000)).toBe("check");
    guide.complete();
    guide.frame(3000, false);
    expect(guide.poll(60000, true, 0)).toBeNull();
  });
  it("coalesces moving frames and allows only one outstanding check", () => {
    const guide = new VisualGuidance();
    guide.start();
    for (let t = 100; t < 5000; t += 100) {
      guide.frame(t, true);
      expect(guide.poll(t, true, 0)).toBeNull();
    }
    expect(guide.poll(6000, true, 0)).toBe("check");
    guide.frame(6100, true);
    expect(guide.poll(7500, true, 0)).toBeNull();
    guide.complete();
    expect(guide.poll(7500, true, 0)).toBe("check");
  });
  it("pauses on a lost response instead of repeatedly spending provider quota", () => {
    const guide = new VisualGuidance();
    guide.start(); guide.frame(1, true);
    expect(guide.poll(2000, true, 0)).toBe("check");
    expect(guide.poll(2000 + LIVE_TIMING.guidanceResponseMs, true, 0)).toBe("timeout");
    guide.frame(50000, true);
    expect(guide.poll(60000, true, 0)).toBeNull();
    guide.resume();
    expect(guide.poll(60000, true, 0)).toBe("check");
  });
  it("cannot check stale media after camera consent is withdrawn", () => {
    const guide = new VisualGuidance();
    guide.start(); guide.frame(1, true); guide.mediaOff();
    expect(guide.poll(5000, true, 0)).toBeNull();
    guide.frame(6000, true);
    expect(guide.poll(8000, true, 0)).toBe("check");
    guide.stop();
    guide.frame(9000, true);
    expect(guide.poll(12000, true, 0)).toBeNull();
  });
});

describe("event-based transcript boundaries", () => {
  it.each(["తెలుగులో చెప్పు", "Explain orbit", "Telugu lo explain chey", "¿Cómo funciona?", "اشرح لي"]) ("keeps arbitrary utterances intact: %s", (utterance) => {
    const saved: string[][] = [];
    const turns = new LiveTurnBuffer((u, a) => saved.push([u, a]));
    expect(turns.input(utterance).fresh).toBe(true);
    turns.output("First ");
    turns.complete();
    turns.output("answer"); // transcription may trail audio completion
    expect(saved).toHaveLength(0);
    expect(turns.input("Next question").fresh).toBe(true);
    expect(saved).toEqual([[utterance, "First answer"]]);
    turns.output("Second answer"); turns.complete(); turns.flush(); turns.flush();
    expect(saved).toEqual([[utterance, "First answer"], ["Next question", "Second answer"]]);
  });
  it("does not split one utterance just because the user pauses", () => {
    const saved: string[][] = [];
    const turns = new LiveTurnBuffer((u, a) => saved.push([u, a]));
    turns.input("I want ");
    expect(turns.input("to explain a longer thought").fresh).toBe(false);
    turns.flush();
    expect(saved).toEqual([["I want to explain a longer thought", ""]]);
  });
});