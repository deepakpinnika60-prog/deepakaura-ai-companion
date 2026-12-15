import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { issueTurnReceipt, verifyTurnReceipt } from "./turnReceipt.server";

const A = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
beforeEach(() => vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-signing-secret"));
afterEach(() => vi.unstubAllEnvs());

describe("server-signed turn receipts", () => {
  it("accepts the same user's non-private turn with the same prompt", async () => {
    const receipt = await issueTurnReceipt({ userId: A, prompt: "  What is RLS?  ", privateTurn: false, now: 1_000_000 });
    expect(await verifyTurnReceipt(receipt ?? "", { userId: A, prompt: "What is RLS?", now: 1_000_500 })).toEqual({ ok: true, issuedAt: 1_000_000 });
  });
  it("never accepts a private turn, even when the client edits the flag", async () => {
    const receipt = (await issueTurnReceipt({ userId: A, prompt: "secret", privateTurn: true, now: 5 }))!;
    expect(await verifyTurnReceipt(receipt, { userId: A, prompt: "secret", now: 6 })).toEqual({ ok: false, reason: "private" });
    const forged = receipt.replace(/^v1\.1\./, "v1.0.");
    expect(await verifyTurnReceipt(forged, { userId: A, prompt: "secret", now: 6 })).toEqual({ ok: false, reason: "signature" });
  });
  it("rejects another user's receipt, a changed prompt, an old receipt and junk", async () => {
    const receipt = (await issueTurnReceipt({ userId: A, prompt: "hello", privateTurn: false, now: 10 }))!;
    expect((await verifyTurnReceipt(receipt, { userId: B, prompt: "hello", now: 11 })).ok).toBe(false);
    expect(await verifyTurnReceipt(receipt, { userId: A, prompt: "hello there", now: 11 })).toEqual({ ok: false, reason: "prompt" });
    expect(await verifyTurnReceipt(receipt, { userId: A, prompt: "hello", now: 10 + 31 * 24 * 3600_000 })).toEqual({ ok: false, reason: "expired" });
    for (const junk of [undefined, "", "v1.0.x.y.z", "a.b.c"]) expect((await verifyTurnReceipt(junk, { userId: A, prompt: "hello" })).ok).toBe(false);
  });
  it("issues and accepts nothing without a signing secret", async () => {
    const receipt = (await issueTurnReceipt({ userId: A, prompt: "hello", privateTurn: false, now: 10 }))!;
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(await issueTurnReceipt({ userId: A, prompt: "hello", privateTurn: false })).toBeNull();
    expect((await verifyTurnReceipt(receipt, { userId: A, prompt: "hello", now: 11 })).ok).toBe(false);
  });
});
