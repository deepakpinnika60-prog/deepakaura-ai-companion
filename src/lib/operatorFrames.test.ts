import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { addFrame } from "./operatorClient";

const step = (shot: string, extra: Record<string, unknown> = {}) => ({ type: "step" as const, status: "s", shot, ...extra });

describe("live view timeline", () => {
  it("a marker on the same screen attaches to that frame instead of duplicating it", () => {
    let f = addFrame([], step("A"));
    f = addFrame(f, step("A", { focus: [10, 20, 5, 5], act: "click" }));
    expect(f).toHaveLength(1);
    expect(f[0].focus).toEqual([10, 20, 5, 5]);
  });
  it("a new screen after the action becomes its own frame", () => {
    let f = addFrame([], step("A", { focus: [1, 1, 1, 1] }));
    f = addFrame(f, step("B"));
    expect(f.map((x) => x.shot)).toEqual(["A", "B"]);
  });
  it("keeps at most 24 frames", () => {
    let f: ReturnType<typeof addFrame> = [];
    for (let k = 0; k < 30; k++) f = addFrame(f, step(`S${k}`));
    expect(f).toHaveLength(24);
    expect(f[0].shot).toBe("S6");
  });
});
