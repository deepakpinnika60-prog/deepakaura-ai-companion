import { describe, expect, it } from "vitest";
import { extractPython, parseExecution, safeFileName, wrapCode } from "@/lib/maxComputer.server";
import { mdToDoc, parsePlan } from "@/lib/maxCore";

describe("MAX cloud computer", () => {
  it("collects printed output, inline charts, errors and the saved-file list", () => {
    const log = [
      JSON.stringify({ type: "stdout", text: "Total: ₹35,000\n" }),
      JSON.stringify({ type: "result", png: "iVBORw0KGgo=" }),
      JSON.stringify({ type: "stdout", text: `__MAX_FILES__["budget.xlsx","chart.png","../secret.txt"]\n` }),
      JSON.stringify({ type: "error", name: "ValueError", value: "bad", traceback: "\u001b[31mline 3\u001b[0m" }),
    ].join("\n");
    const r = parseExecution(log);
    expect(r.stdout).toBe("Total: ₹35,000\n");
    expect(r.charts).toHaveLength(1);
    expect(r.names).toEqual(["budget.xlsx", "chart.png"]);
    expect(r.error).toContain("ValueError: bad");
    expect(r.error).not.toContain("\u001b");
  });
  it("never lets code reach files outside its output folder", () => {
    expect(safeFileName("../../etc/passwd")).toBeNull();
    expect(safeFileName("a/b.csv")).toBeNull();
    expect(safeFileName("report final.docx")).toBe("report final.docx");
  });
  it("runs inside the output folder and reports what it saved", () => {
    const w = wrapCode("print(1)");
    expect(w).toContain('os.chdir("/home/user/output")');
    expect(w).toContain("__MAX_FILES__");
  });
  it("pulls Python out of a fenced answer", () => {
    expect(extractPython("Here:\n```python\nprint('hi')\n```\nDone")).toBe("print('hi')");
  });
  it("turns computer steps into analysis when the computer isn't set up", () => {
    const raw = `[{"role":"coder","title":"Chart costs","brief":"x"},{"role":"writer","title":"Write","brief":"y"}]`;
    expect(parsePlan(raw, "g", { computer: true }).map((s) => s.role)).toEqual(["coder", "writer", "reviewer"]);
    expect(parsePlan(raw, "g", { computer: false }).map((s) => s.role)).toEqual(["analyst", "writer", "reviewer"]);
  });
});

describe("MAX result export", () => {
  it("keeps headings, bullets and tables for Word/PDF", () => {
    const d = mdToDoc("# Budget plan\nIntro **text**\n## Spend\n- Rent ₹12,000\n- Food ₹8,000\n\n| Item | ₹ |\n|---|---|\n| Rent | 12000 |\n| Food | 8000 |", "goal");
    expect(d.title).toBe("Budget plan");
    expect(d.sections[0].body).toBe("Intro text");
    expect(d.sections[1]).toMatchObject({ heading: "Spend", bullets: ["Rent ₹12,000", "Food ₹8,000"] });
    expect(d.sections.find((s) => s.table)?.table).toEqual({ columns: ["Item", "₹"], rows: [["Rent", "12000"], ["Food", "8000"]] });
  });
});

import { nextRunAt, researchBatch, splitSuggestions, steerText, settleStep } from "@/lib/maxCore";
describe("MAX vs Muse/Dots/Grok features", () => {
  it("runs up to three research steps in a row at the same time", () => {
    const raw = JSON.stringify([1, 2, 3, 4].map((n) => ({ role: "researcher", title: `Angle ${n}`, brief: "b" })).concat([{ role: "writer", title: "Write", brief: "w" }]));
    let plan = parsePlan(raw, "compare phones");
    expect(researchBatch(plan)).toEqual([0, 1, 2]);
    for (const k of [0, 1, 2]) plan = settleStep(plan, k, { output: "ok" });
    expect(researchBatch(plan)).toEqual([3]);
    plan = settleStep(plan, 3, { output: "ok" });
    expect(researchBatch(plan)).toEqual([4]); // the writer runs alone
  });
  it("opens attached files on the computer even when the plan forgot to", () => {
    const raw = `[{"role":"writer","title":"Write","brief":"w"}]`;
    expect(parsePlan(raw, "Summarise my sales sheet", { computer: true, inputs: true }).map((s) => s.role)).toEqual(["coder", "writer", "reviewer"]);
  });
  it("takes the three next-step ideas off the end of the report", () => {
    const r = splitSuggestions("# Report\nBody\n\nNEXT: Track prices weekly | Make a PPT | Compare with Samsung");
    expect(r.report).toBe("# Report\nBody");
    expect(r.suggestions).toEqual(["Track prices weekly", "Make a PPT", "Compare with Samsung"]);
    expect(splitSuggestions("No ideas here").suggestions).toEqual([]);
  });
  it("schedules daily repeats one day later and weekly ones seven days later", () => {
    const from = new Date("2026-11-15T00:00:00Z");
    expect(nextRunAt("daily", from)).toBe("2026-11-16T00:00:00.000Z");
    expect(nextRunAt("weekly", from)).toBe("2026-11-22T00:00:00.000Z");
  });
  it("passes the user's mid-task instructions to every later step", () => {
    expect(steerText([])).toBe("");
    expect(steerText([{ at: "t", text: "Only phones under ₹20,000" }])).toContain("Only phones under ₹20,000");
  });
});
