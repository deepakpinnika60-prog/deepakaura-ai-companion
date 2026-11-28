import { describe, expect, it } from "vitest";
import { describeSchedule, nextRunAt, normalizeSchedule, parseAction, wantsOperator, wantsRoutine } from "./operatorCore";

describe("Routines schedule (India time)", () => {
  it("runs later today when 8 AM IST hasn't passed yet", () => {
    // 06:00 IST on Thu 12 Nov 2026 = 00:30 UTC
    expect(nextRunAt(8, [], new Date("2026-11-12T00:30:00Z")).toISOString()).toBe("2026-11-12T02:30:00.000Z");
  });
  it("moves to tomorrow once 8 AM IST has passed", () => {
    // 19:14 IST = 13:44 UTC
    expect(nextRunAt(8, [], new Date("2026-11-12T13:44:00Z")).toISOString()).toBe("2026-11-13T02:30:00.000Z");
  });
  it("weekday-only routines skip the weekend", () => {
    // Fri 13 Nov 2026 after 9 AM IST → next is Mon 16 Nov 09:00 IST (03:30 UTC)
    expect(nextRunAt(9, [1, 2, 3, 4, 5], new Date("2026-11-13T05:00:00Z")).toISOString()).toBe("2026-11-16T03:30:00.000Z");
  });
  it("clamps bad hours and treats all 7 days as every day", () => {
    expect(normalizeSchedule({ hour: 99, days: [0, 1, 2, 3, 4, 5, 6] })).toEqual({ hour: 8, days: [] });
    expect(normalizeSchedule({ hour: "19", days: ["1", 9, 1] })).toEqual({ hour: 19, days: [1] });
  });
  it("labels schedules", () => {
    expect(describeSchedule(8, [])).toBe("Every day · 8 AM");
    expect(describeSchedule(19, [1, 2, 3, 4, 5])).toBe("Weekdays · 7 PM");
    expect(describeSchedule(9, [1])).toBe("Every Mon · 9 AM");
  });
  it("recognises recurring web tasks (English / Tenglish) on Ultra only", () => {
    expect(wantsRoutine("Every morning tell me the gold rate in Hyderabad")).toBe(true);
    expect(wantsRoutine("roju 8 ki tech news cheppu")).toBe(true);
    expect(wantsRoutine("I run every morning")).toBe(false);
    expect(wantsOperator("Every morning tell me the gold rate", "AURA Lite")).toBe(false);
    expect(wantsOperator("Every morning tell me the gold rate", "AURA Ultra")).toBe(true);
  });
  it("parses the planner's schedule action", () => {
    const a = parseAction('{"action":"schedule","schedule":{"goal":"gold rate","hour":8,"days":[]}}');
    expect(a.invalid).toBeUndefined();
    expect(a.schedule?.hour).toBe(8);
  });
});
