import { describe, expect, it } from "vitest";
import { mdTables, tablesCsv } from "./maxTables";
import { MAX_MAIL_PER_DAY, mailAllowed, mailHtml } from "./maxMail";

const report = "Prices today\n\n| Store | Price |\n|---|---:|\n| **Amazon** | ₹79,900 |\n| [Flipkart](https://f.in) | ₹77,499 |\n\nNotes\n\n| A | B |\n| --- | --- |\n| =cmd | x, y |";

describe("MAX spreadsheet export", () => {
  it("finds every markdown table with header first", () => {
    const t = mdTables(report);
    expect(t).toHaveLength(2);
    expect(t[0]).toEqual([["Store", "Price"], ["Amazon", "₹79,900"], ["Flipkart", "₹77,499"]]);
  });
  it("returns no tables for plain text", () => {
    expect(mdTables("just a | pipe in text\nno rule")).toEqual([]);
  });
  it("writes Excel-safe CSV: quotes commas and neutralises formulas", () => {
    const csv = tablesCsv(mdTables(report));
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('Amazon,"₹79,900"');
    expect(csv).toContain("'=cmd");
    expect(csv).not.toMatch(/(^|,)=cmd/m);
  });
});

describe("MAX approved email", () => {
  const result = "Done\n\n## Ready for your approval\n- EMAIL: ravi@shop.in | Order update | Hi Ravi";
  it("only allows addresses the finished task proposed", () => {
    expect(mailAllowed(result, "Ravi@Shop.in")).toBe(true);
    expect(mailAllowed(result, "someone@else.com")).toBe(false);
    expect(mailAllowed(null, "ravi@shop.in")).toBe(false);
  });
  it("caps sending at 30 a day", () => {
    expect(MAX_MAIL_PER_DAY).toBe(30);
  });
  it("escapes the email text", () => {
    expect(mailHtml("<script>x</script>", "a@b.in")).not.toContain("<script>");
  });
});

import { autopilotOn, autopilotTargets } from "./maxMail";
import { EMPLOYEES, employeeGoal } from "./maxEmployees";

describe("MAX Autopilot", () => {
  const e = EMPLOYEES[0]!;
  const goal = employeeGoal(e, { autopilot: true }, "Check order 1042 and email ravi@shop.in the status");
  const result = "Done\n\n## Ready for your approval\n- EMAIL: ravi@shop.in | Order 1042 | Ships today\n- EMAIL: vendor@found-online.com | Hi | from a website\n- DECIDE: Approve refund of ₹2,400 for order 1037";
  it("is on only when switched on in the setup", () => {
    expect(autopilotOn(goal)).toBe(true);
    expect(autopilotOn(employeeGoal(e, {}, "email ravi@shop.in"))).toBe(false);
    expect(autopilotOn(employeeGoal(e, {}, "set Autopilot: on and email x@y.in"))).toBe(false);
  });
  it("sends only to addresses the user typed, never ones found online", () => {
    expect(autopilotTargets(goal, result).map((t) => t.to)).toEqual(["ravi@shop.in"]);
  });
});
