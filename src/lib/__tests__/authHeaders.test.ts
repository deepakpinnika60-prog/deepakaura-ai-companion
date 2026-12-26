import { beforeEach, expect, it, vi } from "vitest";
const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession } } }));
import { requireAccountHeaders } from "../authHeaders";

beforeEach(() => vi.resetAllMocks());
it("signed-out visitors cannot authorize account changes", async () => {
  getSession.mockResolvedValue({ data: { session: null } });
  await expect(requireAccountHeaders()).rejects.toThrow("Sign in to continue");
});
it("a session lookup failure cannot grant account privileges", async () => {
  getSession.mockRejectedValue(new Error("Service unavailable"));
  await expect(requireAccountHeaders()).rejects.toThrow("Sign in to continue");
});
it("existing signed-in accounts retain their bearer", async () => {
  getSession.mockResolvedValue({ data: { session: { access_token: "fixture-token" } } });
  await expect(requireAccountHeaders()).resolves.toEqual({ Authorization: "Bearer fixture-token" });
});