import { afterEach, describe, expect, it, vi } from "vitest";
import { streamChatResponse } from "./chatStream.server";
import type { FleetMsg } from "./auraFleet.server";

const mocks=vi.hoisted(()=>({draft:"",correction:"",failure:"",calls:[] as {tier?:string;messages:FleetMsg[]}[],review:vi.fn(),panel:vi.fn(async()=>[])}));
vi.mock("./auraFleet.server",()=>({
  classifyTask:(msgs:FleetMsg[])=>String(msgs.at(-1)?.content).includes("code")?"code":"reasoning",
  fleetMashup:mocks.panel,
  fleetStream:async function* (opts:{tier?:string;messages:FleetMsg[]}) {mocks.calls.push(opts);if(mocks.draft)yield mocks.draft;if(mocks.failure)throw new Error(mocks.failure);},
}));
vi.mock("./auraCognition.server",async importOriginal=>{
  const original=await importOriginal<typeof import("./auraCognition.server")>();
  return {...original,verify:async(opts:{draft:string;tier?:string;evidence?:string})=>{mocks.review(opts);return {answer:mocks.correction||opts.draft,corrected:!!mocks.correction};}};
});
afterEach(()=>{mocks.calls=[];mocks.draft="";mocks.correction="";mocks.failure="";mocks.review.mockClear();mocks.panel.mockClear();});
const response=(question:string,thinking=false)=>streamChatResponse({messages:[{role:"user",content:question}],sources:[],maxTokens:4096,tier:"lite",thinking,signal:new AbortController().signal,fallback:async()=>"fallback",prepare:async()=>({context:"[1] Real evidence"})});
describe("chat pipeline preflight",()=>{
  it("repairs a text-only build request before showing it",async()=>{
    mocks.draft="A calculator adds numbers.";mocks.correction="```html calculator.html\n<html><button>8</button></html>\n```";
    const text=await response("build a calculator with code").text();
    expect(mocks.review).toHaveBeenCalledOnce();expect(text).not.toContain("A calculator adds numbers.");expect(text).toContain("calculator.html");expect(text).toContain('"type":"done"');
  });
  it("repairs code before any broken draft reaches the user",async()=>{
    mocks.draft="```js\nconst x = ;\n```";mocks.correction="```js\nconst x = 16;\n```";
    const text=await response("write code").text();
    expect(text).not.toContain("const x = ;");expect(text).toContain("const x = 16");
    expect(mocks.review.mock.calls[0]?.[0].tier).toBe("lite");
    expect(mocks.calls[0]?.tier).toBe("lite");
    expect(text).toContain('"type":"done"');
  });
  it("does not open a broken app when repair still fails",async()=>{
    mocks.draft="```html\n<html><script>const x = ;</script></html>\n```";
    const text=await response("write code").text();
    expect(text).toContain('"type":"error"');expect(text).not.toContain('"type":"delta"');expect(text).not.toContain('"type":"done"');
  });
  it("checks explicit maths and retains retrieved evidence during review",async()=>{
    mocks.draft="8 + 8 = 17";mocks.correction="8 + 8 = 16";
    const text=await response("calculate the result").text();
    expect(text).toContain("8 + 8 = 16");expect(text).not.toContain("8 + 8 = 17");
    expect(mocks.review.mock.calls[0]?.[0].evidence).toBe("[1] Real evidence");
  });
  it("does not spend a review pass on already-valid ordinary arithmetic",async()=>{
    mocks.draft="8 + 8 = 16";
    await response("calculate the result").text();expect(mocks.review).not.toHaveBeenCalled();
  });
  it("keeps visible partial text but does not emit done after an interrupted stream",async()=>{
    mocks.draft="A partial explanation. ".repeat(10);mocks.failure="Response interrupted. The partial answer is incomplete.";
    const text=await response("A general explanation").text();
    expect(text).toContain('"type":"delta"');expect(text).toContain("A partial explanation");
    expect(text).toContain('"type":"error"');expect(text).not.toContain('"type":"done"');
  });
  it("ends a refusal without sending a draft or invoking an alternate completion",async()=>{
    mocks.failure="The AI service declined this request.";
    const fallback=vi.fn(async()=>"must not be called");
    const text=await streamChatResponse({messages:[{role:"user",content:"A general explanation"}],sources:[],maxTokens:100,signal:new AbortController().signal,fallback,prepare:async()=>({context:"evidence"})}).text();
    expect(text).toContain('"type":"error"');expect(text).not.toContain('"type":"delta"');expect(text).not.toContain('"type":"done"');
    expect(fallback).not.toHaveBeenCalled();
  });
});