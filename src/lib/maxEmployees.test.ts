import { describe, expect, it } from "vitest";
import { cycleDone, EMPLOYEES, employeeGoal, employeeOf, guardHandoffs, splitHandoffs } from "./maxEmployees";
import { modeOf } from "./maxCore";

describe("MAX digital employees", () => {
  it("has the eight roles from the blueprint, each with an 8-step procedure", () => {
    expect(EMPLOYEES.map((e) => e.id)).toEqual(["ecommerce", "recruitment", "support", "sdr", "finance", "travel", "marketing", "logistics"]);
    for (const e of EMPLOYEES) { expect(e.steps).toHaveLength(8); expect(e.deliverables.length).toBeGreaterThanOrEqual(5); }
  });
  it("finance never approves payments on its own", () => expect(EMPLOYEES.find((e) => e.id === "finance")!.approvals).toMatch(/every payment/));
  it("reads the employee tag by id or title", () => {
    expect(employeeOf("[Employee: finance] Task: invoices")?.id).toBe("finance");
    expect(employeeOf("[Employee: Travel Booking] Task: trip")?.id).toBe("travel");
    expect(employeeOf("plan a trip")).toBeNull();
    expect(modeOf("[Employee: sdr] Task: leads").mode).toBe("employee");
  });
  it("puts the saved setup before the task", () => {
    const g = employeeGoal(EMPLOYEES[0]!, { business: "Pinnika Stores", limit: "₹5,000" }, "check stock");
    expect(g).toBe("[Employee: ecommerce] Business: Pinnika Stores. Approval limit: ₹5,000.\nTask: check stock");
  });
});

describe("approval queue", () => {
  const md = "Headline\n\n## Completed\n- read inbox\n\n## Ready for your approval\n- WEB: Open shiprocket.in and create a pickup for order 1042\n- EMAIL: ravi@shop.in | Order 1042 update | Hi Ravi,\\nYour order ships today.\n- EMAIL: made.up@fake.com | Hello | hi\n- DECIDE: Approve refund of ₹2,400 for order 1037\n\nSources: https://a.com";
  it("splits items out of the report", () => {
    const { report, actions } = splitHandoffs(md);
    expect(report).not.toMatch(/Ready for your approval/);
    expect(report).toMatch(/Sources: https:\/\/a.com/);
    expect(actions.map((a) => a.kind)).toEqual(["web", "email", "email", "decide"]);
    const mail = actions[1]!;
    expect(mail.kind === "email" && mail.body).toBe("Hi Ravi,\nYour order ships today.");
  });
  it("drops emails to addresses that never appeared in the goal or notes", () => {
    const { actions } = splitHandoffs(guardHandoffs(md, "notes mention ravi@shop.in"));
    expect(actions.filter((a) => a.kind === "email").map((a) => a.kind === "email" && a.to)).toEqual(["ravi@shop.in"]);
    expect(actions).toHaveLength(3);
  });
  it("keeps at most six items", () => {
    const many = `## Ready for your approval\n${Array.from({ length: 9 }, (_, i) => `- DECIDE: decision number ${i} to make`).join("\n")}`;
    expect(splitHandoffs(many).actions).toHaveLength(6);
  });
  it("tracks the operating cycle", () => {
    const plan = [{ role: "app", title: "Read orders", status: "done" }, { role: "analyst", title: "Verify: cross-check", status: "pending" }, { role: "writer", title: "Report", status: "pending" }];
    expect(cycleDone({ status: "running", plan })).toBe(3);
    expect(cycleDone({ status: "running", plan: [] })).toBe(1);
    expect(cycleDone({ status: "done", plan })).toBe(6);
  });
});

import { withVerifyStep } from "./maxEmployees";
describe("employee verification step", () => {
  const s = (role: string, title: string) => ({ id: title, role, title, brief: "", status: "pending", attempts: 0 });
  it("adds a Verify step before the first writer", () => {
    expect(withVerifyStep([s("researcher", "Rates"), s("writer", "Report"), s("reviewer", "Review")]).map((x) => x.title)).toEqual(["Rates", "Verify: cross-check every record", "Report", "Review"]);
  });
  it("keeps a plan that already verifies", () => expect(withVerifyStep([s("analyst", "Verify: ids"), s("writer", "Report")])).toHaveLength(2));
});

import { employeeLabel } from "./maxEmployees";
it("names employee tasks by role and task", () => expect(employeeLabel("[Employee: support] Business: X.\nTask: reply to Ravi")).toBe("Customer Support · reply to Ravi"));
