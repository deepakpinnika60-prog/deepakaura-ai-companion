import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => { process.env.APP_USER_CONNECTION_KEY_SECRET = btoa(String.fromCharCode(...new Uint8Array(32).fill(7))); });
const uid = "70a45dda-ad74-43c4-b2dd-a489e894d503";

describe("Google connections", () => {
  it("stores the connection key encrypted and reads it back", async () => {
    const { encryptConnectionKey, decryptConnectionKey } = await import("@/lib/appUserConnections.server");
    const c = await encryptConnectionKey("lovack_secret");
    expect(c).not.toContain("lovack");
    expect(await decryptConnectionKey(c)).toBe("lovack_secret");
  });
  it("only the user who started connecting can finish it, within 10 minutes", async () => {
    const { makeReturnState, readReturnState } = await import("@/lib/appUserConnections.server");
    const st = await makeReturnState(uid, "google_mail", 0);
    expect(await readReturnState(st, 0)).toEqual({ userId: uid, connector: "google_mail" });
    expect(await readReturnState(st.replace(uid, "00000000-0000-0000-0000-000000000000"), 0)).toBeNull();
    expect(await readReturnState(st, 11 * 60_000)).toBeNull();
  });
  it("sending and creating in Google are never read-only actions", async () => {
    const { GOOGLE_TOOLS } = await import("@/lib/googleTools.server");
    for (const n of ["gmail_send", "gmail_draft", "calendar_add", "docs_create", "sheets_create"]) expect(GOOGLE_TOOLS.find((t) => t.name === n)?.readOnly).toBe(false);
  });
});
