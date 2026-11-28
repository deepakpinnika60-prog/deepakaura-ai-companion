import { describe, expect, it } from "vitest";
import { neededGoogleApps } from "@/lib/maxCore";
describe("neededGoogleApps", () => {
  it("email task needs Gmail", () => expect(neededGoogleApps("Check my unread emails and summarize")).toEqual(["google_mail"]));
  it("calendar task needs Calendar", () => expect(neededGoogleApps("What's on my calendar today?")).toEqual(["google_calendar"]));
  it("drive task needs Drive", () => expect(neededGoogleApps("Search my Drive files for the budget")).toEqual(["google_drive"]));
  it("web task needs no app", () => expect(neededGoogleApps("Compare 5G phones under 25000")).toEqual([]));
});
