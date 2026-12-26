import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), createClient: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));
import { getRequestUser } from "../requestAuth.server";

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("SUPABASE_URL", "https://fixture.example.test");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "fixture-publishable-key");
  mocks.createClient.mockReturnValue({ auth: { getUser: mocks.getUser } });
});
afterEach(() => vi.unstubAllEnvs());

it("retired website access cookies never authorize an account", async () => {
  const request = new Request("https://example.test/api/max", {
    headers: { cookie: "aura-access-v1=fixture-retired-cookie" },
  });
  expect(await getRequestUser(request)).toBeNull();
  expect(mocks.createClient).not.toHaveBeenCalled();
});

it("malformed bearers never trigger account or upstream work", async () => {
  expect(await getRequestUser(new Request("https://example.test/api/max", {
    headers: { authorization: "Bearer fixture-invalid" },
  }))).toBeNull();
  expect(mocks.createClient).not.toHaveBeenCalled();
});

it("account service failures stay signed out", async () => {
  mocks.getUser.mockRejectedValue(new Error("Controlled account outage"));
  expect(await getRequestUser(new Request("https://example.test/api/max", {
    headers: { authorization: "Bearer fixture.payload.signature" },
  }))).toBeNull();
});

it("only the account service's verified identity authorizes private work", async () => {
  mocks.getUser.mockResolvedValue({ data: { user: { id: "verified-owner", email: "OWNER@example.test" } }, error: null });
  const user = await getRequestUser(new Request("https://example.test/api/max", {
    headers: { authorization: "Bearer fixture.payload.signature", cookie: "aura-access-v1=unrelated" },
  }));
  expect(user).toMatchObject({ userId: "verified-owner", email: "owner@example.test" });
  expect(mocks.getUser).toHaveBeenCalledWith("fixture.payload.signature");
});