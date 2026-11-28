import { describe, it, expect } from "vitest";
import { checkCode, plan } from "./auraCognition.server";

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
