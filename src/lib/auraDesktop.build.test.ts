import { describe, it, expect } from "vitest";
import { isBuildRequest } from "./auraDesktop";
describe("isBuildRequest", () => {
  it("routes website builds to Studio", () => {
    expect(isBuildRequest("build a website for my bakery")).toBe(true);
    expect(isBuildRequest("oka portfolio website create chey")).toBe(true);
  });
  it("keeps laptop tasks on the laptop", () => {
    expect(isBuildRequest("Notepad open chesi Hello ani type chey")).toBe(false);
    expect(isBuildRequest("open chrome and search google")).toBe(false);
  });
});
