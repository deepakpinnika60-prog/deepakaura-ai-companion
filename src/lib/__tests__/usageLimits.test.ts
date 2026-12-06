import { describe, expect, it } from "vitest";
import { FREE_LIMITS, istDay } from "../usageLimits";

describe("free daily limits", () => {
  it("allows 5 images and 5 files per day", () => {
    expect(FREE_LIMITS).toEqual({ image: 5, file: 5, chat: 50, video: 2 });
  });
  it("starts a new day at midnight India time, not UTC", () => {
    // 18:29 UTC = 23:59 IST same day; 18:31 UTC = 00:01 IST next day
    expect(istDay(Date.UTC(2026, 10, 9, 18, 29))).toBe("2026-11-09");
    expect(istDay(Date.UTC(2026, 10, 9, 18, 31))).toBe("2026-11-10");
  });
});

describe("MAX and Meetings free daily limits", () => {
  it("gives free users 3 MAX tasks and 5 meetings every day", async () => {
    const { TRIAL } = await import("../usageLimits");
    expect(TRIAL.max).toBe(3);
    expect(TRIAL.meeting).toBe(5);
  });
  it("gives free users 5 new AURA Live sessions every day", async () => {
    const { TRIAL } = await import("../usageLimits");
    expect(TRIAL.live).toBe(5);
  });
  it("has no end date — the allowance is daily, not a monthly or launch trial", async () => {
    const mod = await import("../usageLimits");
    expect("lastDay" in mod.TRIAL).toBe(false);
  });
});
