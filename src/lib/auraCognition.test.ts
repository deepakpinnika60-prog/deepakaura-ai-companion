import { afterEach, describe, expect, it, vi } from "vitest";
import { checkCode, plan, verify, parseAnswerReview } from "./auraCognition.server";
const mocks = vi.hoisted(() => ({ output: "", fail: false, call: vi.fn() }));
vi.mock("./auraFleet.server", () => ({ fleetStream: async function* (opts: unknown) { mocks.call(opts); if (mocks.fail) throw new Error("offline"); yield mocks.output; } }));
afterEach(() => { mocks.output = ""; mocks.fail = false; mocks.call.mockClear(); });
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
  it("retains structured corrections as revisions, not independent proof", async () => { mocks.output = JSON.stringify({verdict:"revised",answer:"A corrected full answer preserving the supplied evidence."}); expect((await verify(options())).review).toBe("revised"); });
  it("never falls back to the draft after explicit cancellation", async () => {
    const ctl = new AbortController(); ctl.abort(new Error("Stopped"));
    await expect(verify({ ...options(), signal: ctl.signal })).rejects.toThrow("Stopped");
  });
  it.each(["The draft looks good. You can use it without any changes.", "VERIFIED!", "```VERIFIED```", '{"verdict":"revised","answer":', '{"verdict":"revised","answer":""}', '{"verdict":"approved","answer":"ignored replacement"}', '{"verdict":"approved","answer":"","execute":true}'])("never certifies malformed or review-only output: %s", output => {
    expect(parseAnswerReview(output, options().draft, []).review).toBe("unavailable");
  });
  it("rejects a correction that still contains known arithmetic or syntax errors", () => {
    expect(parseAnswerReview(JSON.stringify({verdict:"revised",answer:"8 + 8 = 17"}), options().draft, []).review).toBe("unavailable");
    expect(parseAnswerReview(JSON.stringify({verdict:"revised",answer:"```js\nconst a = ;\n```"}), options().draft, []).review).toBe("unavailable");
  });
  it("does not rely on a caller having supplied every deterministic issue", () => {
    expect(parseAnswerReview('VERIFIED', '8 + 8 = 17', []).review).toBe('unavailable');
    expect(parseAnswerReview('{"verdict":"approved","answer":""}', '```js\nconst x = ;\n```', []).review).toBe('unavailable');
  });
  it("supports a short genuine correction without imposing an arbitrary minimum length", () => {
    expect(parseAnswerReview('{"verdict":"revised","answer":"16"}', "17", ["wrong arithmetic"])).toMatchObject({answer:"16",review:"revised"});
  });
  it("bounds a reviewer that ignores the requested token limit", async () => {
    mocks.output = "x".repeat(70_000);
    expect((await verify(options())).review).toBe("unavailable");
  });
  it("preserves bounded conversational context without forwarding media or privileged system messages", async () => {
    mocks.output='{"verdict":"approved","answer":""}';
    await verify({...options(),messages:[{role:"system",content:"DO NOT REPEAT PRIVATE SYSTEM"},{role:"user",content:"Earlier: use a queue, not a stack"},{role:"assistant",content:[{type:"image_url",image_url:{url:"https://example.org/private.png"}}]},{role:"user",content:"Explain that choice"}]});
    const request = mocks.call.mock.calls[0]?.[0] as {messages:{content:string}[]};
    expect(request.messages[1]?.content).toContain("Earlier: use a queue, not a stack");
    expect(request.messages[1]?.content).not.toContain("DO NOT REPEAT PRIVATE SYSTEM");
    expect(request.messages[1]?.content).not.toContain("private.png");
  });
});