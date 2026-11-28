import { describe, expect, it } from "vitest";
import { maxPhases } from "../maxPhases";
import type { MaxStep } from "../maxCore";

const step = (id: string, role: MaxStep["role"], status: MaxStep["status"], query?: string): MaxStep => ({ id, role, title: id, brief: "", status, attempts: 0, ...(query ? { query } : {}) });

describe("MAX work phases", () => {
  it("shows planning while no plan exists yet", () => {
    expect(maxPhases([], true)).toEqual([{ key: "plan", label: "Understanding the task & planning", state: "active" }]);
  });
  it("marks searching the web as the live phase with the real search words", () => {
    const p = maxPhases([step("a", "researcher", "done"), step("b", "researcher", "pending", "iphone price"), step("c", "writer", "pending")], true);
    expect(p.map((x) => x.label)).toEqual(["Understanding the task & planning", "Searching the web", "Writing the result"]);
    expect(p[1]).toMatchObject({ state: "active", detail: "“iphone price”" });
    expect(p[2]?.state).toBe("pending");
  });
  it("marks every phase done when the task finished", () => {
    const p = maxPhases([step("a", "researcher", "done"), step("b", "analyst", "done"), step("c", "writer", "done")], false);
    expect(p.every((x) => x.state === "done")).toBe(true);
  });
});
