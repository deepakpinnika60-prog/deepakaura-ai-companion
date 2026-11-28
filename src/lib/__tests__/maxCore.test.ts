import { describe, expect, it } from "vitest";
import { appendLog, fallbackResult, nextStepIndex, parsePlan, settleStep, STEP_RETRIES, teamNotes } from "@/lib/maxCore";

describe("MAX plan", () => {
  it("keeps only allowed work roles and always ends with one Reviewer", () => {
    const plan = parsePlan(`Sure: [{"role":"researcher","title":"Find prices","brief":"x"},{"role":"hacker","title":"Pay","brief":"y"},{"role":"writer","title":"Write","brief":"z"}]`, "goal");
    expect(plan.map((s) => s.role)).toEqual(["researcher", "writer", "reviewer"]);
  });
  it("falls back to research → write → review when the Lead's answer is unusable", () => {
    expect(parsePlan("not json", "Compare phones").map((s) => s.role)).toEqual(["researcher", "writer", "reviewer"]);
  });
  it("caps work at twelve steps plus the Reviewer, so big projects fit", () => {
    const many = JSON.stringify(Array.from({ length: 20 }, (_, i) => ({ role: "analyst", title: `Step ${i}`, brief: "b" })));
    const plan = parsePlan(many, "g");
    expect(plan).toHaveLength(14); // 12 work + added writer + reviewer
    expect(plan.at(-1)?.role).toBe("reviewer");
  });
  it("gives up a step after the retry limit so the team moves on", () => {
    let plan = parsePlan("x", "g");
    for (let k = 0; k < STEP_RETRIES; k++) plan = settleStep(plan, 0, { error: "busy" });
    expect(plan[0].status).toBe("failed");
    expect(nextStepIndex(plan)).toBe(1);
  });
  it("hands earlier finished work to the next teammate and keeps the writer draft as a fallback", () => {
    let plan = parsePlan("x", "g");
    plan = settleStep(plan, 0, { output: "Price A is ₹100" });
    plan = settleStep(plan, 1, { output: "Draft report" });
    expect(teamNotes(plan, 2)).toContain("Price A is ₹100");
    expect(fallbackResult(plan)).toBe("Draft report");
  });
  it("bounds the activity log", () => {
    let log = appendLog([], "lead", "a");
    for (let i = 0; i < 100; i++) log = appendLog(log, "writer", `x${i}`);
    expect(log).toHaveLength(60);
  });
});

describe("MAX research queries", () => {
  it("keeps Researcher searches short and keyword-like", async () => {
    const { searchQuery } = await import("@/lib/maxCore");
    const q = searchQuery("Find the latest retail prices of iPhone 15 and Samsung S24 in India from official sites or major retailers as of today!!", "g");
    expect(q.split(" ").length).toBeLessThanOrEqual(12);
    expect(q.length).toBeLessThanOrEqual(100);
    expect(q).not.toContain("!");
  });
  it("gives each Researcher step a search query", () => {
    const plan = parsePlan(`[{"role":"researcher","title":"Weather","brief":"b","query":"Hyderabad weather weekend"}]`, "plan my weekend");
    expect(plan[0].query).toBe("Hyderabad weather weekend");
  });
});

describe("MAX final report", () => {
  it("keeps the full Writer draft when the Reviewer's answer is cut short", async () => {
    const { pickFinal } = await import("@/lib/maxCore");
    let plan = parsePlan("x", "g");
    plan = settleStep(plan, 1, { output: "Full draft ".repeat(50) });
    const out = pickFinal("Headline answer\n### Cut", plan);
    expect(out.startsWith("Headline answer")).toBe(true);
    expect(out).toContain("Full draft Full draft");
  });
  it("uses the Reviewer's report when it is complete", async () => {
    const { pickFinal } = await import("@/lib/maxCore");
    let plan = parsePlan("x", "g");
    plan = settleStep(plan, 1, { output: "short draft" });
    expect(pickFinal("Final reviewed report that is complete", plan)).toBe("Final reviewed report that is complete");
  });
});

import { excerpt, rankSources, readOnlyTools, sourceLinks } from "@/lib/maxCore";

describe("MAX sources and apps", () => {
  it("drops ads, keeps one page per site and puts Wikipedia after real sources", () => {
    const r = rankSources([
      { title: "W", url: "https://en.wikipedia.org/wiki/Phone" },
      { title: "Ad", url: "https://www.bing.com/aclick?ld=abc" },
      { title: "G1", url: "https://www.gadgets360.com/a" },
      { title: "G2", url: "https://gadgets360.com/b" },
      { title: "S", url: "https://www.smartprix.com/x" },
    ]);
    expect(r.map((x) => x.title)).toEqual(["G1", "S", "W"]);
  });
  it("keeps the sentences that match the query within the budget", () => {
    const page = `${"Filler about cookies and menus here. ".repeat(80)}The Poco X7 costs ₹21,999 in India. ${"More filler text for the page. ".repeat(80)}`;
    const e = excerpt(page, "Poco X7 price India", 300);
    expect(e).toContain("₹21,999");
    expect(e.length).toBeLessThanOrEqual(300);
  });
  it("lists each cited https link once for the Sources cards", () => {
    const s = sourceLinks("See [Gadgets 360](https://www.gadgets360.com/a) and https://smartprix.com/x. Again [dup](https://www.gadgets360.com/a) http://insecure.com");
    expect(s.map((x) => x.url)).toEqual(["https://www.gadgets360.com/a", "https://smartprix.com/x"]);
  });
  it("only lets MAX use read-only app actions", () => {
    expect(readOnlyTools([{ name: "search", readOnly: true }, { name: "create_repo", readOnly: false }, { name: "x" }]).map((t) => t.name)).toEqual(["search"]);
  });
  it("plans an app step only for an app the user really connected", () => {
    const raw = `[{"role":"app","app":"github","title":"Read my repos","brief":"list"},{"role":"app","app":"Jira","title":"Read tickets","brief":"t"}]`;
    const plan = parsePlan(raw, "Summarise my GitHub repos", { apps: ["GitHub"] });
    expect(plan[0]).toMatchObject({ role: "app", app: "GitHub" });
    expect(plan[1].role).toBe("researcher");
  });
});

describe("MAX big projects", () => {
  it("keeps every Writer section in the final result under the Reviewer's summary", async () => {
    const { pickFinal } = await import("@/lib/maxCore");
    const w = (id: string, output: string) => ({ id, role: "writer" as const, title: id, brief: "", status: "done" as const, attempts: 1, output });
    const out = pickFinal("Summary", [w("a", "## Market"), w("b", "## Finance")]);
    expect(out).toContain("Summary");
    expect(out).toContain("## Market");
    expect(out).toContain("## Finance");
  });
});

import { applyCritique as critique, parsePlan as pp } from "@/lib/maxCore";
describe("MAX plan self-check", () => {
  const goal = "Compare 3 CRMs for a 10-person shop and build a cost sheet";
  const draft = pp(JSON.stringify([
    { role: "researcher", title: "CRM prices", brief: "find prices", query: "CRM price India" },
    { role: "analyst", title: "Compare", brief: "compare" },
    { role: "writer", title: "Report", brief: "write" },
  ]), goal, { computer: true });
  it("uses the critic's corrected plan when it found issues", () => {
    const raw = JSON.stringify({ issues: ["no cost sheet step"], plan: [
      { role: "researcher", title: "CRM prices", brief: "find prices", query: "CRM price India" },
      { role: "analyst", title: "Compare", brief: "compare" },
      { role: "coder", title: "Cost sheet", brief: "build xlsx" },
      { role: "writer", title: "Report", brief: "write" },
    ] });
    const r = critique(raw, draft, goal, { computer: true });
    expect(r.issues).toEqual(["no cost sheet step"]);
    expect(r.plan.map((s) => s.role)).toEqual(["researcher", "analyst", "coder", "writer", "reviewer"]);
  });
  it("keeps the draft when the critic finds nothing", () => {
    expect(critique('{"issues":[],"plan":[]}', draft, goal).plan).toBe(draft);
  });
  it("never shrinks a plan to a stub on a broken reply", () => {
    expect(critique('{"issues":["x"],"plan":[{"role":"writer","title":"Write it","brief":"w"}]}', draft, goal).plan).toBe(draft);
    expect(critique("not json", draft, goal).plan).toBe(draft);
  });
});
