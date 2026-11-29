import {describe,it,expect} from "vitest";
import {projectContext} from "./projectContext";
describe("project context",()=>{
  it("includes saved instructions, memory and matching file passages",()=>{
    const result=projectContext({name:"Research",instructions:"Answer briefly",memory:"Copper fox"},[{name:"facts.txt",content:"Launch city is Vijayawada."}],"launch city");
    expect(result).toContain("Answer briefly");expect(result).toContain("Copper fox");expect(result).toContain("Vijayawada");
  });
  it("prefers matching passages in long files without flooding chat",()=>{
    const result=projectContext({name:"A",instructions:"",memory:""},[{name:"long.txt",content:"a".repeat(24000)+"The unique launchcode is FOX73."}],"unique launchcode");
    expect(result).toContain("FOX73");expect(result.length).toBeLessThan(20000);
  });
});