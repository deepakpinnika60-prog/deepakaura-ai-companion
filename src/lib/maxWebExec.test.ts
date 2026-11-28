import { describe, it, expect } from "vitest";
import { judgeAction, proofOf } from "./maxWebExec";
const page = { els: [
  { i: 1, tag: "input", type: "text", l: "Full name" },
  { i: 2, tag: "input", type: "password", l: "Password" },
  { i: 3, tag: "button", type: "submit", t: "Pay now" },
  { i: 4, tag: "button", t: "Next" },
] };
describe("MAX website work", () => {
  it("fills normal fields itself", () => expect(judgeAction({ action: "fill", fields: [{ index: 1, text: "Deepak Pinnika" }] }, page)).toBe("ok"));
  it("clicks Next itself", () => expect(judgeAction({ action: "click", index: 4 }, page)).toBe("ok"));
  it("stops before Pay", () => expect(judgeAction({ action: "click", index: 3 }, page)).toBe("stop-approval"));
  it("never types a password", () => expect(judgeAction({ action: "type", index: 2, text: "x" }, page)).toBe("stop-secret"));
  it("finds a confirmation number", () => expect(proofOf("Thank you! Reference no: AB12345")).toContain("AB12345"));
});

import { resumeTag, splitHandoffs, webActionKey } from "@/lib/maxEmployees";
describe("paused web job resume", () => {
  it("the queue line carries only a sealed token, never the browser address", () => {
    const tag = resumeTag({ sealed: "abcDEF123_-abcDEF123.xyzXYZ987_-xyz", secret: true });
    const md = `Report\n\n## Ready for your approval\n- WEB: fill the form on https://a.com ${tag}\n`;
    expect(md).not.toContain("browserless");
    const { actions } = splitHandoffs(md);
    expect(actions[0]).toMatchObject({ kind: "web", text: "fill the form on https://a.com", resume: { sealed: "abcDEF123_-abcDEF123.xyzXYZ987_-xyz", secret: true } });
  });
  it("the same website action in the same task gets the same once-only key", () => {
    expect(webActionKey("task-1234", "Fill  the form ⟦r:o:abc⟧")).toBe(webActionKey("task-1234", "fill the form"));
    expect(webActionKey("task-1234", "fill the form")).not.toBe(webActionKey("task-9999", "fill the form"));
  });
});
