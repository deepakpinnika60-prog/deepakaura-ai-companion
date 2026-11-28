import { describe, expect, it } from "vitest";
import { parseProposal, parseReflection, parseSkill, pickSkills, proposalRow, skillRow } from "./maxSelf";

describe("MAX self-evolution", () => {
  it("round-trips a saved skill", () => {
    const s = parseSkill(skillRow("GST calculator", "computes GST for invoices", "print(1)"));
    expect(s).toEqual({ name: "GST calculator", purpose: "computes GST for invoices", code: "print(1)" });
  });
  it("only picks skills that share words with the goal", () => {
    const rows = [skillRow("GST calculator", "invoice taxes", "a"), skillRow("Weather chart", "plots rainfall", "b")];
    expect(pickSkills("make a rainfall chart for Hyderabad", rows).map((s) => s.name)).toEqual(["Weather chart"]);
    expect(pickSkills("write a poem", rows)).toEqual([]);
  });
  it("treats unreadable critic output as nothing learned", () => {
    expect(parseReflection("sorry, no")).toEqual({ lessons: [], proposal: null });
  });
  it("drops lessons MAX already knows and caps at 3", () => {
    const r = parseReflection(JSON.stringify({ lessons: ["Use official portals for prices", "a1 lesson number one", "a2 lesson number two", "a3 lesson number three"], proposal: null }), ["use official portals for prices"]);
    expect(r.lessons).toEqual(["a1 lesson number one", "a2 lesson number two", "a3 lesson number three"]);
  });
  it("round-trips a proposal", () => {
    const p = { title: "PDF reader tool", why: "PDF steps failed twice", change: "add a pdf text step" };
    expect(parseProposal(proposalRow(p))).toEqual(p);
  });
});
