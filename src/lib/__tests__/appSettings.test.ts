import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, meetsSeverity, parseSettings, publicConfig } from "../appSettings";

describe("owner controls", () => {
  it("keeps the shipped limits when nothing is saved or the row is broken", () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("garbage")).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS.limit_chat).toBe(50);
    expect(DEFAULT_SETTINGS.limit_live).toBe(5);
  });
  it("applies owner limits and ignores wrong types or negative numbers", () => {
    const s = parseSettings({ limit_chat: 80, limit_image: -3, limit_video: "9", live_enabled: false });
    expect(s.limit_chat).toBe(80);
    expect(s.limit_image).toBe(0);
    expect(s.limit_video).toBe(DEFAULT_SETTINGS.limit_video);
    expect(s.live_enabled).toBe(false);
  });
  it("alerts only at or above the chosen severity", () => {
    expect(meetsSeverity("high", "medium")).toBe(true);
    expect(meetsSeverity("low", "medium")).toBe(false);
    expect(meetsSeverity("critical", "critical")).toBe(true);
  });
  it("never exposes internal switches to visitors", () => {
    const pub = publicConfig(parseSettings({ maintenance_message: " Back at 6 PM " }));
    expect(pub.maintenance_message).toBe("Back at 6 PM");
    expect(pub).not.toHaveProperty("telegram_alerts");
    expect(pub).not.toHaveProperty("live_enabled");
  });
});
