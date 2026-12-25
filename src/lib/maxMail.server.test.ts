import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ count: vi.fn(), reservation: vi.fn(), remove: vi.fn(), fetch: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => ({
  select: () => ({ eq: () => ({ gt: mocks.count }) }),
  insert: () => ({ select: () => ({ single: mocks.reservation }) }),
  delete: () => ({ eq: mocks.remove }),
}) } }));
import { sendMaxMail } from "./maxMail.server";
const mail = { userId: "owner", taskId: "task", replyTo: "owner@example.com", to: " Recipient@Example.com ", subject: "తెలుగు సమీక్ష", body: "Approved draft" };
beforeEach(() => {
  mocks.count.mockReset().mockResolvedValue({ count: 0, error: null });
  mocks.reservation.mockReset().mockResolvedValue({ data: { id: "reservation" }, error: null });
  mocks.remove.mockReset().mockResolvedValue({ error: null });
  mocks.fetch.mockReset(); vi.stubGlobal("fetch", mocks.fetch); vi.stubEnv("RESEND_API_KEY", "test-key-not-a-credential");
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe("MAX delivery uncertainty guard", () => {
  it.each([{ count: null, error: null }, { count: 0, error: { message: "offline" } }])("refuses delivery when daily history is unknown: %j", async (history) => {
    mocks.count.mockResolvedValue(history);
    expect(await sendMaxMail(mail)).toMatchObject({ ok: false, status: 503 });
    expect(mocks.reservation).not.toHaveBeenCalled(); expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("keeps the existing daily cap and refuses before sending", async () => {
    mocks.count.mockResolvedValue({ count: 100000, error: null });
    expect(await sendMaxMail(mail)).toMatchObject({ ok: false, status: 429 });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("does not disguise a reservation outage as successful or already-sent delivery", async () => {
    mocks.reservation.mockResolvedValue({ data: null, error: { code: "08006" } });
    expect(await sendMaxMail(mail)).toMatchObject({ ok: false, status: 503 });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("preserves duplicate protection for an already reserved address", async () => {
    mocks.reservation.mockResolvedValue({ data: null, error: { code: "23505" } });
    expect(await sendMaxMail(mail)).toMatchObject({ ok: false, status: 409 });
    expect(mocks.fetch).not.toHaveBeenCalled(); expect(mocks.remove).not.toHaveBeenCalled();
  });
  it.each(["disconnect", "provider 500", "provider 503"])("does not remove the reservation after ambiguous %s", async (failure) => {
    if (failure === "disconnect") mocks.fetch.mockRejectedValue(new Error("timeout"));
    else mocks.fetch.mockResolvedValue(new Response("unavailable", { status: failure === "provider 500" ? 500 : 503 }));
    expect(await sendMaxMail(mail)).toMatchObject({ ok: false, status: 502 });
    expect(mocks.remove).not.toHaveBeenCalled(); expect(mocks.fetch).toHaveBeenCalledOnce();
  });
  it("allows retry only after a confirmed rejection and releases the reservation", async () => {
    mocks.fetch.mockResolvedValue(new Response("rejected", { status: 400 }));
    expect(await sendMaxMail(mail)).toMatchObject({ ok: false, status: 503 });
    expect(mocks.remove).toHaveBeenCalledWith("id", "reservation");
  });
  it("sends exactly the approved message to the normalized address and retains the guard", async () => {
    mocks.fetch.mockResolvedValue(Response.json({ id: "delivery" }));
    expect(await sendMaxMail(mail)).toMatchObject({ ok: true });
    const [url, options] = mocks.fetch.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(JSON.parse(options.body)).toMatchObject({ to: ["recipient@example.com"], subject: mail.subject, text: mail.body, reply_to: mail.replyTo });
    expect(mocks.remove).not.toHaveBeenCalled();
  });
});