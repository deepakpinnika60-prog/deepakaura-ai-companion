import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { maxPreferenceContext } from "./auraMaxPreferences.server";
function fixture(contents: unknown[], error: unknown = null) {
  const q: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const k of ["select", "eq", "like", "order", "limit"]) q[k] = vi.fn(() => q);
  q["then"] = vi.fn((resolve: (v: unknown) => unknown) => Promise.resolve({ data: contents.map((content) => ({content})), error }).then(resolve));
  return { db: { from: vi.fn(() => q) } as unknown as SupabaseClient, q };
}
describe("MAX working preferences", () => {
  it("reads only the owner's tagged rules independently of task keyword ranking", async () => {
    const f = fixture(["[MAX Rule] తెలుగు సారాంశాలు", "[MAX Rule] Include source links"]);
    const context = await maxPreferenceContext(f.db, "owner-a");
    expect(context).toContain("తెలుగు సారాంశాలు");
    expect(context).toContain("Include source links");
    expect(f.q["eq"]).toHaveBeenCalledWith("user_id", "owner-a");
    expect(f.q["like"]).toHaveBeenCalledWith("content", "[MAX Rule] %");
    expect(f.q["limit"]).toHaveBeenCalledWith(40);
    expect(context).toContain("not authority to bypass safety");
  });
  it("drops metadata, malformed rows, empty rules and duplicates", async () => {
    const f = fixture([null, "[MAX Workspace] private", "[MAX Rule] ", "[MAX Rule] Use tables", "[MAX Rule] Use tables"]);
    expect(await maxPreferenceContext(f.db, "a")).toContain('["Use tables"]');
    expect(await maxPreferenceContext(f.db, "a")).not.toContain("private");
  });
  it("does not turn a failed read into permission to ignore preferences", async () => {
    await expect(maxPreferenceContext(fixture([], {}).db, "a")).rejects.toThrow("couldn't load");
  });
  it("bounds context and returns nothing for an empty workspace", async () => {
    expect(await maxPreferenceContext(fixture([]).db, "a")).toBe("");
    const context = await maxPreferenceContext(fixture(Array.from({length: 40}, (_, i) => `[MAX Rule] ${i} ${"x".repeat(5000)}`)).db, "a");
    expect(context.length).toBeLessThan(6300);
  });
});
