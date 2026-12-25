import { beforeEach, expect, it, vi } from "vitest";
const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession } } }));
import { requireAccountHeaders } from "../authHeaders";

beforeEach(() => vi.resetAllMocks());
it("screen preview cannot authorize account changes without a session", async () => {
  getSession.mockResolvedValue({ data: { session: null } });
  await expect(requireAccountHeaders()).rejects.toThrow("account changes are unavailable");
});
it("a session lookup failure cannot grant preview account privileges", async () => {
  getSession.mockRejectedValue(new Error("Service unavailable"));
  await expect(requireAccountHeaders()).rejects.toThrow("account changes are unavailable");
});
it("existing signed-in accounts retain their bearer", async () => {
  getSession.mockResolvedValue({ data: { session: { access_token: "fixture-token" } } });
  await expect(requireAccountHeaders()).resolves.toEqual({ Authorization: "Bearer fixture-token" });
});