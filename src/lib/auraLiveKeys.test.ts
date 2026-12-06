import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { liveCredentials, mintLiveToken, signLiveReceipt, verifyLiveReceipt, type LiveReceipt } from "./auraLiveKeys.server";
import { LIVE_RECOVERY, liveFailureKind } from "./auraLiveRecovery";

const env = { GEMINI_API_KEY: "primary-test", LITE_GEMINI_API_KEY: "lite-test", GEMINI_API_KEY_FALLBACK: "backup-test", GEMINI_CODER_API_KEY: "never-use" };
beforeAll(() => vi.stubGlobal("crypto", webcrypto));
afterAll(() => vi.unstubAllGlobals());
describe("Live credential isolation and bounded failover", () => {
  it("uses Lite first for free users, Ultra first for paid users, then the shared backup", () => {
    expect(liveCredentials(env, "lite").map(c => c.key)).toEqual(["lite-test", "backup-test", "primary-test"]);
    expect(liveCredentials(env, "ultra").map(c => c.key)).toEqual(["primary-test", "backup-test", "lite-test"]);
  });
  it("does not retry the same secret under a second name or use coding keys", () => {
    expect(liveCredentials({ ...env, LITE_GEMINI_API_KEY: "primary-test", GEMINI_API_KEY_FALLBACK: " " }, "lite")).toEqual([{ slot: "LITE_GEMINI_API_KEY", key: "primary-test" }]);
  });
  it("uses the third key after quota and authentication denial without exposing credentials in URLs", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({}, { status: 429 })).mockResolvedValueOnce(Response.json({}, { status: 403 })).mockResolvedValueOnce(Response.json({ name: "ephemeral-test" }));
    const result = await mintLiveToken(liveCredentials(env, "ultra"), {}, new AbortController().signal, fetcher);
    expect(result.token).toBe("ephemeral-test");
    expect(result.slot).toBe("LITE_GEMINI_API_KEY");
    expect(fetcher).toHaveBeenCalledTimes(3);
    for (const [url, options] of fetcher.mock.calls) {
      expect(url).toBe("https://generativelanguage.googleapis.com/v1alpha/auth_tokens");
      expect(options?.redirect).toBe("manual");
    }
  });
  it("does not waste keys on an invalid model/setup", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({}, { status: 400 }));
    const result = await mintLiveToken(liveCredentials(env, "ultra"), {}, new AbortController().signal, fetcher);
    expect(result.fatal).toBe(true);
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it("drops a provider-specific resumption handle when the credential changes", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({}, { status: 429 })).mockResolvedValueOnce(Response.json({ name: "new-token" }));
    await mintLiveToken(liveCredentials(env, "ultra"), (slot: string) => ({ sessionResumption: slot === "GEMINI_API_KEY" ? { handle: "old-project-handle" } : {} }), new AbortController().signal, fetcher);
    const setups = fetcher.mock.calls.map(call => JSON.parse(String(call[1]?.body)) as { bidiGenerateContentSetup: { sessionResumption: unknown } });
    expect(setups[0]?.bidiGenerateContentSetup.sessionResumption).toEqual({ handle: "old-project-handle" });
    expect(setups[1]?.bidiGenerateContentSetup.sessionResumption).toEqual({});
  });
  it("bounds attempts when every credential fails and obeys cancellation", async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
    await mintLiveToken(liveCredentials(env, "ultra"), {}, new AbortController().signal, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(3);
    const controller = new AbortController(); controller.abort();
    await mintLiveToken(liveCredentials(env, "ultra"), {}, controller.signal, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
});
describe("owner-bound recovery authorization", () => {
  const now = 1700000000000;
  const receipt: LiveReceipt = { id: "00000000-0000-4000-8000-000000000001", owner: "owner-a", tier: "lite", expires: now + LIVE_RECOVERY.sessionMs, failed: [], slot: "LITE_GEMINI_API_KEY", reconnects: 0 };
  it("accepts only the original owner and signing credential", async () => {
    const ticket = await signLiveReceipt(receipt, "test-signing-secret");
    expect(await verifyLiveReceipt(ticket, "test-signing-secret", "owner-a", now)).toEqual(receipt);
    expect(await verifyLiveReceipt(ticket, "test-signing-secret", "owner-b", now)).toBeNull();
    expect(await verifyLiveReceipt(ticket, "wrong-secret", "owner-a", now)).toBeNull();
  });
  it("rejects tampered, malformed, expired and over-budget receipts", async () => {
    const ticket = await signLiveReceipt(receipt, "test-signing-secret");
    for (const value of ["", "x.y", `${ticket}.extra`, `x${ticket}`, "a".repeat(3000)]) expect(await verifyLiveReceipt(value, "test-signing-secret", "owner-a", now)).toBeNull();
    expect(await verifyLiveReceipt(ticket, "test-signing-secret", "owner-a", receipt.expires)).toBeNull();
    const excessive = await signLiveReceipt({ ...receipt, reconnects: 13 }, "test-signing-secret");
    expect(await verifyLiveReceipt(excessive, "test-signing-secret", "owner-a", now)).toBeNull();
  });
});
describe("provider error categories", () => {
  it("does not confuse a generic 1011 server failure with quota exhaustion", () => {
    expect(liveFailureKind(1011, "Internal error")).toBe("resume");
    expect(liveFailureKind(1011, "RESOURCE_EXHAUSTED")).toBe("quota");
    expect(liveFailureKind(1008, "Invalid setup")).toBe("fatal");
    expect(liveFailureKind(1006, "")).toBe("resume");
  });
});