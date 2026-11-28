import { describe, it, expect } from "vitest";
import { parseAction, pageFingerprint, backtrackTarget, boxCentre } from "./operatorCore";

describe("universal agent pillars", () => {
  it("parses and clamps a pixel tap", () => {
    expect(parseAction('{"action":"tap","x":140,"y":-3}')).toMatchObject({ action: "tap", x: 100, y: 0 });
    expect(parseAction('{"action":"tap","x":"a"}').invalid).toBe(true);
  });
  it("detects that a click changed nothing", () => {
    const p = { url: "https://a.com", text: "hello", els: [] };
    expect(pageFingerprint(p)).toBe(pageFingerprint({ ...p }));
    expect(pageFingerprint(p)).not.toBe(pageFingerprint({ ...p, text: "hello world" }));
  });
  it("backtracks to the last different real page", () => {
    expect(backtrackTarget(["https://a.com", "https://b.com", "https://c.com"], "https://c.com")).toBe("https://b.com");
    expect(backtrackTarget(["https://c.com"], "https://c.com")).toBeNull();
  });
  it("finds an element's centre for a pixel tap", () => {
    expect(boxCentre([10, 20, 30, 40])).toEqual({ x: 25, y: 40 });
  });
});
