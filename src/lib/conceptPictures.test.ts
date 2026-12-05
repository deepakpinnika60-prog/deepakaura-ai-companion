import { describe, expect, it } from "vitest";
import { parseVisualPlan, titleMatches } from "./conceptPictures.server";

describe("parseVisualPlan", () => {
  it("turns the planner JSON into hero, diagram and card slots", () => {
    const slots = parseVisualPlan('```json\n{"hero":"Electron","diagrams":["Double-slit experiment","Atom"],"items":["Electricity","Computer","Chemistry","Quantum computing","Extra"]}\n```');
    expect(slots.map(s => s.role)).toEqual(["hero", "diagram", "diagram", "card", "card", "card", "card"]);
    expect(slots[1]!.query).toBe("Double-slit experiment");
  });
  it("returns nothing for unreadable replies", () => {
    expect(parseVisualPlan("sorry")).toEqual([]);
    expect(parseVisualPlan("{bad json")).toEqual([]);
  });
});

describe("titleMatches", () => {
  it("rejects articles that drift off the concept", () => {
    expect(titleMatches("Double-slit experiment", "Double-slit experiment")).toBe(true);
    expect(titleMatches("Borra Caves", "Borra Caves")).toBe(true);
    expect(titleMatches("Borra Caves", "Visakhapatnam Port")).toBe(false);
  });
});

import { conceptAnchor, placeConceptPictures, type ConceptPicture } from "./heroPictures";

describe("placeConceptPictures", () => {
  const pics: ConceptPicture[] = [
    { role: "hero", concept: "Electron", url: "https://x.org/cloud.png", caption: "Electron" },
    { role: "diagram", concept: "Double-slit experiment", url: "https://x.org/slit.png", caption: "Double-slit experiment" },
    { role: "diagram", concept: "Atomic orbital", url: "https://x.org/atom.png", caption: "Atomic orbital" },
    { role: "card", concept: "Electricity", url: "https://x.org/elec.png", caption: "Electricity" },
    { role: "diagram", concept: "Quantum tunnelling", url: "https://x.org/tunnel.png", caption: "Quantum tunnelling" },
  ];
  const answer = "# Electron\nAn electron is a negative particle.\n\n## Role in Atoms\nElectrons fill shells.\n\n## The Double-Slit Experiment\nElectrons interfere.\n\n## Applications\n- **Electricity:** current is moving electrons.\n- **Computers:** chips switch electrons.";
  const out = placeConceptPictures(answer + conceptAnchor(answer, pics));
  const at = (s: string) => out.indexOf(s);

  it("puts the hero after the intro and each diagram under its own section", () => {
    expect(at("cloud.png")).toBeGreaterThan(at("negative particle"));
    expect(at("cloud.png")).toBeLessThan(at("## Role in Atoms"));
    expect(at("atom.png")).toBeGreaterThan(at("fill shells"));
    expect(at("atom.png")).toBeLessThan(at("## The Double-Slit"));
    expect(at("slit.png")).toBeGreaterThan(at("Electrons interfere"));
    expect(at("slit.png")).toBeLessThan(at("## Applications"));
  });
  it("turns the matching list item into a thumbnail card", () => {
    expect(out).toContain("- ![Electricity](https://x.org/elec.png) **Electricity:**");
  });
  it("drops pictures whose concept the answer never covers and hides the marker", () => {
    expect(out).not.toContain("tunnel.png");
    expect(out).not.toContain("aura-pics");
  });
});

import { repairImageMarkdown } from "./heroPictures";
describe("repairImageMarkdown", () => {
  it("keeps Wikipedia URLs with brackets as one picture", () => {
    expect(repairImageMarkdown("![Seine](https://x.org/Pont_(Paris).jpg)")).toBe("![Seine](https://x.org/Pont_%28Paris%29.jpg)");
  });
  it("joins a URL pushed onto the next line", () => {
    expect(repairImageMarkdown("![Seine](\nhttps://x.org/a.jpg)")).toBe("![Seine](https://x.org/a.jpg)");
  });
  it("is stable when run twice", () => {
    const once = repairImageMarkdown("![a](https://x.org/b_(c).png) text");
    expect(repairImageMarkdown(once)).toBe(once);
  });
});

import { titleMatches as tm } from "./heroPictures";
describe("picture sync edge cases", () => {
  it("repairs a picture whose URL is split across lines with brackets", () => {
    expect(repairImageMarkdown("![Seine](\nhttps://x.org/Pont_(Paris).jpg\n) next")).toBe("![Seine](https://x.org/Pont_%28Paris%29.jpg) next");
  });
  it("leaves ordinary text in brackets alone", () => {
    expect(repairImageMarkdown("see ![x](not a url) and (this)")).toBe("see ![x](not a url) and (this)");
  });
  it("matches Telugu headings to Telugu concepts", () => {
    expect(tm("గుహలు", "## బొర్రా గుహలు")).toBe(true);
    expect(tm("గుహలు", "## కాఫీ తోటలు")).toBe(false);
  });
  it("puts the hero after the first paragraph when the answer has no title", () => {
    const pic: ConceptPicture = { role: "hero", concept: "Cloud computing", url: "https://x.org/c.png", caption: "Cloud computing" };
    const out = placeConceptPictures(`Cloud computing is on-demand computing.\n\n## Models\nPublic and private.\n\n<!--aura-pics ${JSON.stringify([pic])}-->`);
    expect(out.indexOf("![Cloud computing]")).toBeLessThan(out.indexOf("## Models"));
  });
});
