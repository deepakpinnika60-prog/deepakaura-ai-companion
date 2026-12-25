import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { settleMaxReminders } from "./auraMaxReminders.server";
import { encodeWorkspace } from "./auraMaxWorkspace";
function fixture({ write = true, readError = false } = {}) {
  const row = {
    id: "reminder-a",
    user_id: "owner-a",
    created_at: "today",
    content: encodeWorkspace({
      kind: "reminder",
      title: "Review",
      status: "scheduled",
      dueAt: "2026-12-25T10:00:00.000Z",
    }),
  };
  const q: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const method of ["select", "like", "lte", "order", "limit", "eq", "update"])
    q[method] = vi.fn(() => q);
  q["then"] = vi.fn((resolve: (v: unknown) => unknown) =>
    Promise.resolve({ data: [row], error: readError ? {} : null }).then(resolve),
  );
  q["maybeSingle"] = vi.fn(async () => ({ data: write ? { id: row.id } : null, error: null }));
  return { db: { from: vi.fn(() => q) } as unknown as SupabaseClient, q, row };
}
describe("MAX reminder scheduler", () => {
  it("uses owner filters and content compare-and-set so edited/cancelled records cannot be overwritten", async () => {
    const f = fixture();
    expect(await settleMaxReminders(f.db, "owner-a", Date.parse("2026-12-25T12:00:00.000Z"))).toBe(
      1,
    );
    expect(f.q["eq"]).toHaveBeenCalledWith("user_id", "owner-a");
    expect(f.q["eq"]).toHaveBeenCalledWith("content", f.row.content);
    expect(f.q["update"]).toHaveBeenCalledWith({
      content: encodeWorkspace({
        kind: "reminder",
        title: "Review",
        status: "due",
        dueAt: "2026-12-25T10:00:00.000Z",
      }),
    });
    expect(f.q["limit"]).toHaveBeenCalledWith(50);
  });
  it("does not claim delivery when a concurrent worker or owner already changed the row", async () => {
    const f = fixture({ write: false });
    expect(await settleMaxReminders(f.db, "owner-a", Date.parse("2026-12-25T12:00:00Z"))).toBe(0);
  });
  it("fails closed on storage failure", async () => {
    const f = fixture({ readError: true });
    await expect(settleMaxReminders(f.db, "owner-a")).rejects.toThrow("could not check");
    expect(f.q["update"]).not.toHaveBeenCalled();
  });
  it("does not settle future records even if a storage response includes one", async () => {
    const f = fixture();
    expect(await settleMaxReminders(f.db, "owner-a", Date.parse("2026-12-25T09:00:00Z"))).toBe(0);
    expect(f.q["update"]).not.toHaveBeenCalled();
  });
});
