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
  it("keeps script checks separate from learned language confidence", () => {
    expect(scoreReply({id:"native",prompt:"",expectScript:"english"},"తెలుగు జవాబు")).toEqual(["script telugu != english"]);
    expect(scoreReply({id:"empty",prompt:"",expectScript:"english"},"123")).toEqual(["script other != english"]);
    expect(scoreReply({id:"wrong",prompt:"",expectScript:"telugu"},"Latin text")).not.toEqual([]);
  });
  it("selects nothing from an empty policy", () => expect(selectExemplars(EMPTY_POLICY, "hello")).toEqual([]));
  it("honors a zero-character evaluation limit", () => expect(scoreReply({ id: "empty", prompt: "", maxChars: 0 }, "text")).toEqual(["length 4 > 0"]));
  it("does not retrieve examples with an invalid selection budget", () => {
    const policy = { version: 1, pairs: [], exemplars: [{ id: "x", messages: [{ role: "user" as const, content: "hello" }], ideal: "Hi", tags: [] }] };
    for (const k of [0, -1, Number.NaN, Infinity]) expect(selectExemplars(policy, "hello", k)).toEqual([]);
  });
});
