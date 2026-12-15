import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), getUser: vi.fn() }));
vi.mock("../integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: mocks.rpc, auth: { getUser: mocks.getUser } } }));
vi.mock("../lib/appSettings.server", () => ({ getAppSettings: async () => ({ limit_image: 5, limit_tts: 300, limit_max: 3 }) }));
import { consumeCeiling, consumeTrial, consumeUsage, releaseUsage } from "../lib/usage.server";

const request = () => new Request("http://localhost/x", { headers: { authorization: "Bearer a.b.c" } });
afterEach(() => vi.resetAllMocks());

describe("daily allowance checks fail closed", () => {
  it("blocks a paid operation with a retryable 503 when the usage database fails", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "db down" } });
    expect(await consumeUsage(request(), "image")).toMatchObject({ ok: false, status: 503 });
    mocks.rpc.mockRejectedValue(new Error("network"));
    expect(await consumeUsage(request(), "image")).toMatchObject({ ok: false, status: 503 });
    mocks.rpc.mockResolvedValue({ data: {}, error: null });
    expect(await consumeUsage(request(), "image")).toMatchObject({ ok: false, status: 503 });
    expect(await consumeCeiling("u1", "tts")).toMatchObject({ ok: false, status: 503 });
    expect(await consumeTrial("u1", "max")).toMatchObject({ ok: false, status: 503 });
  });
  it("returns 429 at the limit and 401 without a session", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    mocks.rpc.mockResolvedValue({ data: { ok: false, plan: "free", remaining: 0, limit: 5 }, error: null });
    expect(await consumeUsage(request(), "image")).toMatchObject({ ok: false, status: 429 });
    expect(await consumeCeiling("u1", "tts")).toMatchObject({ ok: false, status: 429 });
    expect(await consumeUsage(new Request("http://localhost/x"), "image")).toMatchObject({ ok: false, status: 401 });
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: { message: "bad" } });
    expect(await consumeUsage(request(), "image")).toMatchObject({ ok: false, status: 401 });
  });
  it("counts free users, passes paid users uncounted, and passes the limit to the atomic counter", async () => {
    mocks.rpc.mockResolvedValue({ data: { ok: true, plan: "free", remaining: 299, limit: 300 }, error: null });
    expect(await consumeCeiling("u1", "tts")).toEqual({ ok: true, counted: true });
    expect(mocks.rpc).toHaveBeenCalledWith("consume_usage", { _user: "u1", _kind: "tts", _limit: 300 });
    mocks.rpc.mockResolvedValue({ data: { ok: true, plan: "pro", remaining: -1 }, error: null });
    expect(await consumeCeiling("u1", "tts")).toEqual({ ok: true, counted: false });
  });
  it("releasing a use never throws", async () => {
    mocks.rpc.mockRejectedValue(new Error("network"));
    await expect(releaseUsage("u1", "tts")).resolves.toBeUndefined();
  });
});
