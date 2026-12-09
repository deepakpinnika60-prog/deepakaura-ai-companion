/** A delivered partial report is not a successfully completed task. */
export function taskReportState(steps: { status: string; output?: string }[], result: string | null): { status: "done" | "failed"; error: string | null } {
  if (!result?.trim()) return { status: "failed", error: "No final report was produced." };
  if (!steps.length || steps.some(step => step.status !== "done" || !step.output?.trim())) return { status: "failed", error: "Some required steps did not complete. The partial report and available files have been kept." };
  return { status: "done", error: null };
}