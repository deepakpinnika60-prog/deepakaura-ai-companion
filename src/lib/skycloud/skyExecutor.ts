import type { SkyBrainReply, SkyDecision } from "./skyBrain";
import type { SkyAction, SkyThink } from "./skyProtocol";

/** Bound one delegation independently of voice turns. All actions still use the shared tool gate. */
export const SKY_EXECUTOR_ROUNDS = 12;
type Result = { response: Record<string, unknown>; silent?: boolean };
export type ExecutorIO = {
  current(): boolean;
  decide(note: string): Promise<SkyBrainReply>;
  act(actions: SkyAction[]): Promise<Result>;
  think(request: SkyThink): Promise<Result>;
  finish(proof: string): Promise<Result>;
};

export async function executeTask(io: ExecutorIO): Promise<Result> {
  const record: string[] = [];
  for (let round = 0; round < SKY_EXECUTOR_ROUNDS; round++) {
    if (!io.current()) return { response: { result: "cancelled" } };
    const reply = await io.decide(record.slice(-8).join("\n").slice(-4000));
    if (!io.current()) return { response: { result: "cancelled" } };
    if (!reply.ok || !reply.decision) return { response: { result: "failed", reason: reply.ok ? "No executable decision returned." : reply.error } };
    const decision: SkyDecision = reply.decision;
    if (decision.status === "need_user") return { response: { result: "need_user", reason: decision.reason } };
    const r = decision.status === "done" ? await io.finish(decision.proof) : decision.status === "think" ? await io.think(decision.request) : await io.act(decision.actions);
    if (!io.current()) return { response: { result: "cancelled" } };
    const result = r.response["result"];
    if (result === "ended" || result === "paused" || result === "cancelled" || result === "declined" || (result === "refused" && r.response["retryable"] !== true) || (result === "failed" && r.response["retryable"] === false)) return r;
    // Record real results, never a speculative plan; no blind replay on failure.
    record.push(JSON.stringify({ round: round + 1, decision: decision.status === "act" ? decision.actions.map((a) => ({ action: a.action, target: a.target, op: a.op })) : decision.status === "think" ? decision.request : "finish", result: r.response }).slice(0, 1800));
  }
  return { response: { result: "need_user", reason: "The task reached its bounded planning budget without verified completion. Progress was kept; it is not reported as done." } };
}

/** Parsed coordinates are normalized; shared tools accept the screen grid. */
export function wireAction(a: SkyAction): Record<string, unknown> {
  const { points, ...rest } = a;
  const out: Record<string, unknown> = { ...rest };
  for (const key of ["x", "y", "x2", "y2"] as const) if (a[key] !== undefined) out[key] = Math.round(a[key] * 1000);
  if (points) out["points"] = Array.from({ length: points.length / 2 }, (_, i) => `${Math.round(points[i * 2]! * 1000)},${Math.round(points[i * 2 + 1]! * 1000)}`).join(" ");
  return out;
}
