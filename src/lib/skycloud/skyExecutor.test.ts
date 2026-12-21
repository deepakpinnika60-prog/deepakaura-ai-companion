import { describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { executeTask, wireAction, SKY_EXECUTOR_ROUNDS, type ExecutorIO } from "./skyExecutor";
import { parseDecision, type SkyBrainReply } from "./skyBrain";
import { parseAction, parseStroke } from "./skyProtocol";
import { judgeAction } from "./skyGuard";
const require_ = createRequire(import.meta.url);
const { cleanAction } = require_("../../../desktop/sky-act.cjs") as { cleanAction(a: unknown): Record<string, unknown> | null };
const policy = require_("../../../desktop/sky-policy.cjs") as { judge(a: unknown): { level: string } };
const action = parseAction({ action: "files", op: "list", path: "Downloads", target: "downloads", risk: "none" })!;
const actReply: SkyBrainReply = { ok: true, text: "next", decision: { status: "act", actions: [action] } };
const doneReply: SkyBrainReply = { ok: true, text: "checked", decision: { status: "done", proof: "The requested saved result is present" } };
const io = (): ExecutorIO => ({ current: () => true, decide: vi.fn(async () => actReply), act: vi.fn(async () => ({ response: { result: "done", detail: "read" } })), think: vi.fn(async () => ({ response: { result: "done", draft: "d1" } })), finish: vi.fn(async () => ({ response: { result: "ended" } })) });
describe("independent task execution", () => {
  it("continues to verified completion without another voice turn", async () => {
    const d = io(); d.decide = vi.fn().mockResolvedValueOnce(actReply).mockResolvedValueOnce(doneReply);
    expect((await executeTask(d)).response["result"]).toBe("ended");
    expect(d.act).toHaveBeenCalledTimes(1); expect(d.finish).toHaveBeenCalledWith(doneReply.ok && doneReply.decision?.status === "done" ? doneReply.decision.proof : "");
  });
  it.each(["declined", "paused", "cancelled", "refused"])("does not route around %s", async (result) => {
    const d = io(); d.act = vi.fn(async () => ({ response: { result } }));
    expect((await executeTask(d)).response["result"]).toBe(result); expect(d.decide).toHaveBeenCalledTimes(1);
  });
  it("stops on policy failures and planner outages", async () => {
    const d = io(); d.act = vi.fn(async () => ({ response: { result: "failed", retryable: false } }));
    expect((await executeTask(d)).response["result"]).toBe("failed"); expect(d.decide).toHaveBeenCalledTimes(1);
    d.decide = vi.fn(async () => ({ ok: false as const, error: "offline" })); expect((await executeTask(d)).response["reason"]).toBe("offline");
  });
  it("does not execute a stale decision after Stop", async () => {
    const d = io(); let current = true; d.current = () => current; d.decide = vi.fn(async () => { current = false; return actReply; });
    expect((await executeTask(d)).response["result"]).toBe("cancelled"); expect(d.act).not.toHaveBeenCalled();
  });
  it("passes failed observations to the next decision and does not blindly retry", async () => {
    const d = io(); d.act = vi.fn(async () => ({ response: { result: "failed", retryable: true, reason: "No such control" } }));
    d.decide = vi.fn().mockResolvedValueOnce(actReply).mockResolvedValueOnce({ ok: true, text: "choice", decision: { status: "need_user", reason: "Which folder?" } });
    expect((await executeTask(d)).response["result"]).toBe("need_user"); expect(d.decide).toHaveBeenLastCalledWith(expect.stringContaining("No such control"));
  });
  it("caps repeated planning without claiming completion", async () => {
    const d = io(); expect((await executeTask(d)).response["result"]).toBe("need_user"); expect(d.decide).toHaveBeenCalledTimes(SKY_EXECUTOR_ROUNDS); expect(d.finish).not.toHaveBeenCalled();
  });
  it("delegates writing through think and retains its draft in the next decision", async () => {
    const d = io(); d.decide = vi.fn().mockResolvedValueOnce({ ok: true, text: "write", decision: { status: "think", request: { kind: "code", ask: "Write a file" } } }).mockResolvedValueOnce(doneReply);
    expect((await executeTask(d)).response["result"]).toBe("ended"); expect(d.think).toHaveBeenCalledWith({ kind: "code", ask: "Write a file" }); expect(d.decide).toHaveBeenLastCalledWith(expect.stringContaining("d1"));
    expect(parseDecision('{"status":"think","kind":"code","ask":"Write a file"}')).toMatchObject({ status: "think", request: { kind: "code" } });
  });
  it("does not accept an unsupported action or a partly valid batch", () => {
    expect(parseDecision('{"status":"act","actions":[{"action":"key","keys":"enter"},{"action":"wipe_disk"}]}')).toBeNull();
    expect(parseDecision('{"status":"done","proof":"yes"}')).toBeNull();
    expect(parseDecision('{"status":"act","actions":[]}')).toBeNull();
  });
});
describe("native drawing contract", () => {
  it("preserves every point through the model, page and desktop contracts", () => {
    const a = parseAction({ action: "stroke", points: "200,300 250,350 300,300", target: "canvas", risk: "none" })!;
    expect(a.points).toEqual([0.2, 0.3, 0.25, 0.35, 0.3, 0.3]);
    expect(parseAction(wireAction(a))).toEqual(a);
    const cleaned = cleanAction({ type: "stroke", points: a.points, target: "canvas" });
    expect(cleaned).toMatchObject({ nx: 0.2, ny: 0.3, points: a.points }); expect(policy.judge(cleaned).level).toBe("run");
    expect(judgeAction(a, { canAct: true, companion: true, surface: "monitor", history: [], now: 1 }).decision).toBe("run");
    expect(judgeAction(a, { canAct: true, companion: true, surface: "window", history: [], now: 1 }).decision).toBe("refuse");
  });
  it.each(["", "10,20", "10,20 nope", "10,20 30,", "10,20 3000,40", "10,20 NaN,40"])("rejects invalid paths: %s", (path) => expect(parseStroke(path)).toBeNull());
  it("rejects oversized paths instead of silently truncating", () => expect(parseStroke(Array(161).fill("10,20").join(" "))).toBeNull());
});
