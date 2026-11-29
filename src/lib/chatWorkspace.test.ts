import { describe,it,expect } from "vitest";
import {chatTool,reviseSelection,qualitySummary} from "./chatWorkspace";
describe("chat workspaces",()=>{
  it("routes explicit research to existing MAX",()=>expect(chatTool("/max Research solar prices")).toEqual({tool:"max",goal:"Research solar prices"}));
  it("doesn't start a tool for ordinary conversation",()=>expect(chatTool("What is MAX?")).toBeNull());
  it("routes meetings only to approved meeting hosts",()=>{expect(chatTool("/meet https://meet.google.com/abc-defg-hij")?.tool).toBe("meetings");expect(chatTool("/meet https://meet.google.com.evil.test/a")).toBeNull();});
  it("keeps voice camera consent separate",()=>expect(chatTool("/live")).toEqual({tool:"live",goal:""}));
  it("changes only the selected text",()=>expect(reviseSelection("one two three",4,7,"new")).toBe("one new three"));
  it("rejects an invalid selection",()=>expect(()=>reviseSelection("abc",0,5,"x")).toThrow());
  it("counts failures and averages successful responses only",()=>expect(qualitySummary([{outcome:"success",duration_ms:1200,first_token_ms:300,rating:"up",tier:"AURA Lite",provider:null,model:null},{outcome:"failed",duration_ms:9000,first_token_ms:null,rating:null,tier:"AURA Ultra",provider:null,model:null}])).toEqual({total:2,failed:1,good:1,bad:0,averageMs:1200,firstMs:300}));
});