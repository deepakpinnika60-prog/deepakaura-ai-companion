import { describe, expect, it } from "vitest";
import { compactText, formState, ratingHint, unfilledFields } from "./operatorCore";
import { cooldownMs, stripThinking } from "./operatorBrain.server";

describe("big web tasks: page reading", () => {
  it("collapses a long category menu so products and prices fit", () => {
    const menu = ["Books", "Travel", "Mystery", "Fantasy", "Poetry", "Romance", "Horror", "Humor", "Classics", "Music"];
    const out = compactText([...menu, "It's Only the Himalayas", "£45.17", "In stock"].join("\n"));
    expect(out).toContain("+6 more");
    expect(out).toContain("£45.17");
    expect(out).not.toContain("Romance");
  });
  it("reads star ratings drawn with CSS classes or labels", () => {
    expect(ratingHint("star-rating Five")).toBe("5/5");
    expect(ratingHint("a-icon a-star-4-5")).toBe("4.5/5");
    expect(ratingHint("", "4.2 out of 5 stars")).toBe("4.2/5");
    expect(ratingHint("btn-start primary")).toBe("");
  });
});

describe("big web tasks: busy AI models", () => {
  it("waits as long as Groq asks", () => {
    expect(cooldownMs(429, null, "Please try again in 21.675s. Need more tokens?")).toBe(22_175);
  });
  it("honours Retry-After and parks retired models for an hour", () => {
    expect(cooldownMs(429, "7", "")).toBe(7000);
    expect(cooldownMs(404, null, "no longer available")).toBe(3_600_000);
  });
  it("drops thinking text before the JSON answer", () => {
    expect(stripThinking('<think>{"x":1}</think>{"action":"done"}')).toBe('{"action":"done"}');
  });
});

describe("big web tasks: honest forms", () => {
  const els = [
    { i: 1, tag: "input", l: "First Name", v: "Ravi" },
    { i: 2, tag: "input", l: "Subjects", combo: 1 },
    { i: 3, tag: "input", type: "radio", l: "Male", on: 0 },
    { i: 4, tag: "input", type: "password", l: "Password", secret: 1 },
  ];
  it("flags fields that did not take the value, never the private ones", () => {
    const missed = unfilledFields([{ index: 1, text: "Ravi" }, { index: 2, text: "Maths" }, { index: 3, text: "yes" }, { index: 4, text: "x" }], { els, text: "Subjects" });
    expect(missed).toEqual(["Subjects", "Male radio"]);
  });
  it("accepts an autocomplete once its chip shows on the page", () => {
    expect(unfilledFields([{ index: 2, text: "Maths" }], { els, text: "Subjects Maths ×" })).toEqual([]);
  });
  it("reports empty fields as EMPTY and hides private ones", () => {
    const s = formState(els);
    expect(s).toContain("Subjects: EMPTY");
    expect(s).not.toContain("Password");
  });
});

describe("big web tasks: daily AI quotas", () => {
  it("parks a model for the hours Gemini asks when its daily free quota is used up", () => {
    expect(cooldownMs(429, null, '"retryDelay": "61633s"')).toBe(61_633_500);
    expect(cooldownMs(429, null, "Please retry in 17h7m13.3s.")).toBe(((17 * 60 + 7) * 60 + 13.3) * 1000 + 500);
  });
});

describe("big web tasks: one bad model reply", () => {
  it("retries a model soon after it broke JSON mode instead of parking it for an hour", () => {
    expect(cooldownMs(400, null, '{"error":{"message":"Failed to generate JSON. Please adjust your prompt."}}')).toBe(3000);
    expect(cooldownMs(400, null, "Tool choice is none, but model called a tool")).toBe(3000);
  });
});
