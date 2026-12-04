import { describe, expect, it } from "vitest";
import { heroPicturesFirst } from "./heroPictures";

const a = "![Front](https://a.com/1.jpg)", b = "![Room](https://b.com/2.jpg)", c = "![Bed](https://c.com/3.jpg)", d = "![Roof](https://d.com/4.jpg)";

describe("hero pictures first", () => {
  it("moves pictures written at the end to right under the title", () => {
    const out = heroPicturesFirst(`## 🏠 What Is a House?\nA house is a home.\n\n${a}\n${b}\n${c}`);
    expect(out.split("\n").slice(0, 5)).toEqual(["## 🏠 What Is a House?", "", a, b, c]);
  });
  it("puts pictures at the very top when there is no title", () => {
    expect(heroPicturesFirst(`A house is a home.\n${a}`).startsWith(`\n${a}`) || heroPicturesFirst(`A house is a home.\n${a}`).startsWith(a)).toBe(true);
  });
  it("keeps a fourth picture inline where the model placed it", () => {
    const out = heroPicturesFirst(`## T\n${a}\n${b}\n${c}\n### Roof\nText\n${d}`);
    expect(out.indexOf(d)).toBeGreaterThan(out.indexOf("### Roof"));
  });
  it("never moves picture syntax inside code blocks", () => {
    const src = "```md\n" + a + "\n```";
    expect(heroPicturesFirst(src)).toBe(src);
  });
});
