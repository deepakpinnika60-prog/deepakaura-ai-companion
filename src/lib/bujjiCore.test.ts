import { describe, it, expect } from "vitest";
import { instantAnswer, scrub, createScrubber } from "./bujjiCore.server";

describe("bujji core", () => {
  it("answers greetings instantly", () => {
    expect(instantAnswer("hi")).toContain("AURA");
  });
  it("answers founder question with Deepak", () => {
    expect(instantAnswer("who built you?")).toContain("Deepak");
  });
  it("escalates real questions", () => {
    expect(instantAnswer("explain quantum entanglement")).toBeNull();
    expect(instantAnswer("hi, solve 2x+3=7")).toBeNull();
  });
  it("scrubs provider leaks", () => {
    expect(scrub("I am Gemini, here to help")).toBe("I'm AURA, here to help");
  });
  it("streaming scrubber catches split leaks", () => {
    const s = createScrubber(20);
    const out = ["Hello there friend. I am Gem", "ini and ", "I can help you today with lots."].map((t) => s.push(t)).join("") + s.flush();
    expect(out).not.toContain("Gemini");
    expect(out).toContain("I'm AURA");
  });
});
