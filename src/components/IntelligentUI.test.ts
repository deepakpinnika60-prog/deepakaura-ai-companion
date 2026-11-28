import { test, expect } from "vitest";
import { splitIntelligent, evalFormula } from "./IntelligentUI";
test("split", () => {
  const p = splitIntelligent('Hi\n```aura-ui\n{"type":"bars","items":[]}\n```\nbye ```aura-ui\n{"ty');
  expect(p.map(x=>x.kind)).toEqual(["md","ui","md","pending"]);
});
test("formula safe", () => {
  expect(evalFormula("p*r/100", {p:1000,r:5})).toBe(50);
  expect(evalFormula("Math.pow(a,2)", {a:3})).toBe(9);
  expect(evalFormula("alert(1)", {})).toBeNull();
  expect(evalFormula("window.x", {})).toBeNull();
});
