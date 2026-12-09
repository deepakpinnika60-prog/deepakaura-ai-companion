import {describe,it,expect} from "vitest";
import {gradeQualityAnswer} from "./auraQualityEval";
describe("quality evaluation is falsifiable",()=>{
  it("fails empty answers, hallucinated facts, wrong numbers and language drift",()=>{
    expect(gradeQualityAnswer("",{}).passed).toBe(false);
    expect(gradeQualityAnswer("Amount is 160",{numbers:[16]}).passed).toBe(false);
    expect(gradeQualityAnswer("హలో ठीक है",{script:"telugu"}).passed).toBe(false);
    expect(gradeQualityAnswer("Secret is invented",{forbidden:["invented"]}).passed).toBe(false);
  });
  it("accepts equivalent supplied facts without testing one fixed response string",()=>{
    expect(gradeQualityAnswer("16 మొత్తం; చెల్లింపు శుక్రవారం",{numbers:[16],anyOf:[["శుక్రవారం","Friday"]],script:"telugu"}).passed).toBe(true);
    expect(gradeQualityAnswer("Payment is due Friday, amount 16.",{numbers:[16],anyOf:[["శుక్రవారం","Friday"]],script:"latin"}).passed).toBe(true);
  });
  it("does not call a response correct merely because it is fluent",()=>{
    expect(gradeQualityAnswer("A clear and useful answer.",{anyOf:[["INV-2041"]]}).passed).toBe(false);
  });
});