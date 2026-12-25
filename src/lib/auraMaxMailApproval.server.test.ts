import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { RequestUser } from "./requestAuth.server";
import { sendApprovedMaxGoogleMail } from "./auraMaxMailApproval.server";
const args = { to: "OWNER@example.com", subject: "Review", body: "Approved draft" };
function fixture() {
  const task = vi.fn().mockResolvedValue({ data: { id: "task", status: "done", result: "## Ready for your approval\n- EMAIL: owner@example.com | Review | Approved draft" }, error: null });
  const eq = vi.fn(); const q = { select: vi.fn(() => q), eq: (...input: unknown[]) => { eq(...input); return q; }, maybeSingle: task };
  const from = vi.fn(() => q);
  const single = vi.fn().mockResolvedValue({ data: { id: "reservation" }, error: null });
  const remove = vi.fn().mockResolvedValue({ error: null });
  const deletion = { eq: vi.fn(() => deletion), then: (resolve: (v: unknown) => unknown) => remove().then(resolve) };
  const insert = vi.fn(() => ({ select: () => ({ single }) }));
  const adminFrom = vi.fn(() => ({ insert, delete: () => deletion }));
  return { user: { userId: "owner", sb: { from } } as unknown as RequestUser, admin: { from: adminFrom } as unknown as SupabaseClient, task, eq, from, single, insert, deletion, remove, adminFrom };
}
describe("MAX durable approved Gmail delivery", () => {
  it("verifies the owner's finished task and reserves its exact approved recipient before sending", async () => {
    const f = fixture(); const send = vi.fn(async () => "Sent");
    expect(await sendApprovedMaxGoogleMail(f.user, f.admin, "task", args, send)).toEqual({ ok: true, text: "Sent" });
    expect(f.eq).toHaveBeenCalledWith("user_id", "owner"); expect(f.eq).toHaveBeenCalledWith("id", "task");
    expect(f.insert).toHaveBeenCalledWith({ user_id: "owner", task_id: "task", to_addr: "owner@example.com", subject: "Review" });
    expect(send).toHaveBeenCalledWith({ ...args, to: "owner@example.com" }); expect(f.remove).not.toHaveBeenCalled();
  });
  it.each([null, { id: "task", status: "running", result: "" }, { id: "task", status: "done", result: "No email approved" }])("refuses unavailable, unfinished or unrelated task: %j", async (task) => {
    const f = fixture(); f.task.mockResolvedValue({ data: task, error: null }); const send = vi.fn();
    expect(await sendApprovedMaxGoogleMail(f.user, f.admin, "task", args, send)).toMatchObject({ ok: false, status: 403 });
    expect(f.insert).not.toHaveBeenCalled(); expect(send).not.toHaveBeenCalled();
  });
  it("refuses malformed input and task-read failure without calling the provider", async () => {
    const f = fixture(); const send = vi.fn();
    expect(await sendApprovedMaxGoogleMail(f.user, f.admin, "task", { ...args, to: "not-an-email" }, send)).toMatchObject({ status: 400 });
    expect(f.from).not.toHaveBeenCalled();
    f.task.mockResolvedValue({ data: null, error: new Error("offline") });
    expect(await sendApprovedMaxGoogleMail(f.user, f.admin, "task", args, send)).toMatchObject({ status: 503 });
    expect(send).not.toHaveBeenCalled();
  });
  it("uses the unique reservation to stop overlapping sends and later retries", async () => {
    const f = fixture(); let reserved = false;
    f.single.mockImplementation(async () => {
      if (reserved) return { data: null, error: { code: "23505" } };
      reserved = true; return { data: { id: "reservation" }, error: null };
    });
    const send = vi.fn(async () => "Sent");
    const results = await Promise.all(Array.from({ length: 20 }, () => sendApprovedMaxGoogleMail(f.user, f.admin, "task", args, send)));
    expect(results.filter((r) => r.ok)).toHaveLength(1); expect(send).toHaveBeenCalledOnce();
    expect(await sendApprovedMaxGoogleMail(f.user, f.admin, "task", args, send)).toMatchObject({ status: 409, canFallback: false });
  });
  it.each(["not_connected", "reconnect_required"])("allows fallback only after confirmed %s and successful reservation release", async (message) => {
    const f = fixture(); const send = vi.fn(async () => { throw new Error(message); });
    expect(await sendApprovedMaxGoogleMail(f.user, f.admin, "task", args, send)).toMatchObject({ ok: false, canFallback: true });
    expect(f.deletion.eq).toHaveBeenCalledWith("user_id", "owner"); expect(f.deletion.eq).toHaveBeenCalledWith("id", "reservation");
    f.remove.mockResolvedValue({ error: new Error("failed") });
    expect(await sendApprovedMaxGoogleMail(f.user, f.admin, "task", args, send)).toMatchObject({ canFallback: false });
  });
  it("keeps reservation after a lost response, preventing automatic resend or fallback", async () => {
    const f = fixture(); const send = vi.fn(async () => { throw new Error("connection ended after sending"); });
    expect(await sendApprovedMaxGoogleMail(f.user, f.admin, "task", args, send)).toMatchObject({ ok: false, status: 502, canFallback: false });
    expect(f.remove).not.toHaveBeenCalled();
  });
  it("does not call Gmail when the reservation cannot be saved", async () => {
    const f = fixture(); f.single.mockResolvedValue({ data: null, error: { code: "08006" } }); const send = vi.fn();
    expect(await sendApprovedMaxGoogleMail(f.user, f.admin, "task", args, send)).toMatchObject({ status: 503, canFallback: false });
    expect(send).not.toHaveBeenCalled();
  });
});