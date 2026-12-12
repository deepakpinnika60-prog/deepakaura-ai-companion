import { describe, it, expect } from "vitest";
import { detectScript, scoreReply, selectExemplars, EMPTY_POLICY } from "./auraModel";

describe("AURA model core", () => {
  it("detects scripts", () => {
    expect(detectScript("నేను బాగున్నాను")).toBe("telugu");
    expect(detectScript("chala tired ga undi bro naku")).toBe("tanglish");
    expect(detectScript("How does photosynthesis work")).toBe("english");
    expect(detectScript("😀 123")).toBe("other");
  });
  it("scores replies", () => {
    expect(scoreReply({ id: "a", prompt: "hi", mustNot: ["As an AI"], maxChars: 50 }, "As an AI I can help")).toEqual(['contains "As an AI"']);
    expect(scoreReply({ id: "b", prompt: "hi", expectScript: "english" }, "Hey, what's up?")).toEqual([]);
  });
  it("selects nothing from an empty policy", () => expect(selectExemplars(EMPTY_POLICY, "hello")).toEqual([]));
});
