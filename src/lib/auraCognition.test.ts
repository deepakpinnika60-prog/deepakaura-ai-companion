import { afterEach, describe, expect, it, vi } from "vitest";
import { checkCode, plan, verify } from "./auraCognition.server";
const mocks = vi.hoisted(() => ({ output: "", fail: false }));
vi.mock("./auraFleet.server", () => ({ fleetStream: async function* () { if (mocks.fail) throw new Error("offline"); yield mocks.output; } }));
afterEach(() => { mocks.output = ""; mocks.fail = false; });
const options = () => ({ question: "Review", draft: "A complete draft answer with concrete evidence.", issues: [] as string[], signal: new AbortController().signal });
describe("checkCode", () => {
  it("passes clean code", () => {
    expect(checkCode("```js\nfunction a(){ return [1,2]; }\n```")).toEqual([]);
  });
  it("flags unclosed fence", () => {
    expect(checkCode("```js\nconst a = 1;")).toContain("unclosed code fence");
  });
  it("flags unbalanced braces", () => {
    expect(checkCode("```js\nfunction a(){ if (x) { return 1; }\n```").length).toBe(1);
  });
  it("flags truncated html", () => {
    expect(checkCode("```html\n<html><body>hi</body>\n```")).toContain("HTML missing </html>");
  });
  it("ignores braces inside strings", () => {
    expect(checkCode('```js\nconst s = "{";\n```')).toEqual([]);
  });
});

describe("plan", () => {
  it("gives task playbooks", () => {
    expect(String(plan("reasoning").content)).toMatch(/step by step/);
  });
});
describe("honest review outcomes", () => {
  it("accepts only the explicit approval response as approved", async () => { mocks.output = "VERIFIED"; expect((await verify(options())).review).toBe("approved"); });
  it("does not let model approval override deterministic failures", async () => { mocks.output = "VERIFIED"; expect((await verify({ ...options(), issues: ["invalid arithmetic"] })).review).toBe("unavailable"); });
  it("does not turn outage or an empty review into approval", async () => {
    mocks.fail = true; expect((await verify(options())).review).toBe("unavailable");
    mocks.fail = false; expect((await verify(options())).review).toBe("unavailable");
  });
  it("retains meaningful corrections and marks them as revisions, not independent proof", async () => { mocks.output = "A corrected full answer preserving the supplied evidence."; expect((await verify(options())).review).toBe("revised"); });
  it("never falls back to the draft after explicit cancellation", async () => {
    const ctl = new AbortController(); ctl.abort(new Error("Stopped"));
    await expect(verify({ ...options(), signal: ctl.signal })).rejects.toThrow("Stopped");
  });
});