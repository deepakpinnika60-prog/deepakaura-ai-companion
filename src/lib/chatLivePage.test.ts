import { describe, it, expect } from "vitest";
import { wantsLivePage } from "./chatStream.server";
describe("wantsLivePage", () => {
  it("opens app requests as live pages", () => expect(wantsLivePage("Build me a working calculator")).toBe(true));
  it("respects a named language", () => expect(wantsLivePage("python lo calculator rayi")).toBe(false));
});
