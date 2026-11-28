import { describe, expect, it } from "vitest";
import { alertText, explainError, isNoise, pageName, providerAlertText } from "../errorExplain";

describe("plain-language Telegram error alerts", () => {
  it("names the screen in plain words", () => {
    expect(pageName("/")).toBe("Home chat");
    expect(pageName("/max")).toBe("MAX");
    expect(pageName("/meetings?x=1")).toBe("Meetings");
  });
  it("says which user it came from", () => {
    const t = alertText({ message: "Server error 500: POST /api/max", route: "/max", email: "a@b.com", when: "now" });
    expect(t).toContain("Who: a@b.com");
    expect(t).toContain("Where: MAX");
    expect(t).toContain("MAX task crashed on the server");
  });
  it("marks server crashes urgent and dropped internet as FYI", () => {
    expect(explainError("Server error 500: POST /api/max").level).toBe("urgent");
    expect(explainError("Network error: /api/mcp/list — Failed to fetch").level).toBe("info");
  });
  it("explains a free user hitting an Ultra feature", () => {
    expect(explainError("Request failed 403: POST /api/meetings").title).toBe("Free user tried meeting join");
  });
  it("never alerts preview-platform noise", () => {
    expect(isNoise("Network error: /__l5e/trackevents — Failed to fetch")).toBe(true);
    expect(isNoise("Server error 500: POST /api/max")).toBe(false);
  });
  it("says chat keeps working when one AI provider fails", () => {
    expect(providerAlertText({ kind: "AI", provider: "Groq", status: 429, when: "now" })).toContain("switched to the next provider");
    expect(providerAlertText({ kind: "AI", provider: "ALL", status: 0, when: "now" })).toContain("Needs you now");
  });
});
