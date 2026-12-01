import { describe, it, expect } from "vitest";
import { extractVideoPrompt } from "@/routes/index";
describe("video intent", () => {
  it("detects", () => {
    expect(extractVideoPrompt("generate a video of a cat dancing")).toBe("a cat dancing");
    expect(extractVideoPrompt("oka cat video chey")).toBe("cat");
    expect(extractVideoPrompt("make a video player component")).toBeNull();
  });
});
