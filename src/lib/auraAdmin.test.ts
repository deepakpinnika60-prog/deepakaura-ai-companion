import { describe, expect, it, vi } from "vitest";
import { assertAuraAdmin } from "./auraAdmin.server";
describe("admin authorization", () => {
  it("reads protected roles through the authenticated user's client", async () => {
    const rpc = vi.fn(async () => ({ data: true, error: null }));
    await expect(assertAuraAdmin({ claims: {}, userId: "verified-user", supabase: { rpc } })).resolves.toBeUndefined();
    expect(rpc).toHaveBeenCalledWith("has_role", { _user_id: "verified-user", _role: "admin" });
  });
  it("does not accept client-editable role claims or string true", async () => {
    for (const data of [false, "true", null]) {
      await expect(assertAuraAdmin({ claims: { user_metadata: { role: "admin" } }, userId: "verified-user", supabase: { rpc: async () => ({ data, error: null }) } })).rejects.toThrow("Forbidden");
    }
  });
  it("fails closed when role lookup fails", async () => {
    await expect(assertAuraAdmin({ claims: {}, userId: "verified-user", supabase: { rpc: async () => ({ data: true, error: new Error("offline") }) } })).rejects.toThrow("Forbidden");
  });
  it("preserves the existing owner access using verified claims only", async () => {
    const rpc = vi.fn();
    await expect(assertAuraAdmin({ claims: { email: "justdeepak000@gmail.com" }, userId: "verified-owner", supabase: { rpc } })).resolves.toBeUndefined();
    expect(rpc).not.toHaveBeenCalled();
  });
});