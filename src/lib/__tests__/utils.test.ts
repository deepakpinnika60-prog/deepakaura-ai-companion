import { expect, it } from "vitest";
import { cn } from "../utils";
it("returns a string when class inputs include numbers", () => {
  expect(cn(4, "p-2", "p-4")).toBe("4 p-4");
  expect(cn()).toBe("");
});