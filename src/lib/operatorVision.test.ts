import { describe, expect, it } from "vitest";
import { parseAction, visionElements } from "./operatorCore";

describe("Web Operator eyes", () => {
  it("accepts a look action with its question", () => {
    const a = parseAction('{"action":"look","question":"where is the calendar next button?"}');
    expect(a.action).toBe("look");
    expect(a.question).toBe("where is the calendar next button?");
    expect(a.invalid).toBeUndefined();
  });
  it("lists elements with their on-screen boxes for the vision model", () => {
    const out = visionElements({ els: [{ i: 3, tag: "button", t: "Apply leave" }], boxes: { "3": [10.4, 20.6, 30, 5] } });
    expect(out).toBe('#3 button "Apply leave" @[10,21,30,5]');
  });
});
