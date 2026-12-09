import { describe, expect, it } from "vitest";
import { taskReportState } from "./auraTaskCompletion";
describe("background completion evidence", () => {
  it("requires every work/review step and a nonempty report before success", () => {
    expect(taskReportState([{ status: "done", output: "research" }, { status: "done", output: "review" }], "final")).toEqual({ status: "done", error: null });
  });
  it.each(["pending", "failed"])("does not mark a task done when one prerequisite is %s", status => {
    expect(taskReportState([{ status, output: "draft" }, { status: "done", output: "review" }], "partial report").status).toBe("failed");
  });
  it("rejects empty step output, missing plans and absent final reports", () => {
    expect(taskReportState([{ status: "done", output: " " }], "report").status).toBe("failed");
    expect(taskReportState([], "report").status).toBe("failed");
    expect(taskReportState([{ status: "done", output: "step" }], " ").status).toBe("failed");
  });
});