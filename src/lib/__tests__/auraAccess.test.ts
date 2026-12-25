import { afterEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ useSession: vi.fn(), getRequest: vi.fn() }));
vi.mock("@tanstack/react-start/server", () => mocks);
import {
  accessStatus,
  matchesAccessPassword,
  validAccessVersion,
  passwordVersion,
  unlockAccess,
  lockAccess,
  accessExemptPath,
  ACCESS_MAX_AGE,
} from "../auraAccess.server";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
// Synthetic fixtures only, never a deployed password or session key.
const fixture = "fixture-only-test-access";
function setup() {
  vi.stubEnv("OWNER_ACCESS_PASSWORD", fixture);
  vi.stubEnv("OWNER_SESSION_SECRET", "fixture-only-session-encryption-key-32chars");
  vi.stubEnv("OWNER_ACCESS_DISABLED", "false");
  mocks.getRequest.mockReturnValue(
    new Request("https://example.test/access", { headers: { origin: "https://example.test" } }),
  );
}
describe("temporary shared website gate", () => {
  it("rejects wrong, missing, short, and oversized passwords", () => {
    expect(matchesAccessPassword("wrong", fixture)).toBe(false);
    expect(matchesAccessPassword(fixture, undefined)).toBe(false);
    expect(matchesAccessPassword("short", "short")).toBe(false);
    expect(matchesAccessPassword("a".repeat(513), fixture)).toBe(false);
    expect(matchesAccessPassword(fixture, fixture)).toBe(true);
  });
  it("password change invalidates previous sessions and malformed versions fail closed", () => {
    expect(validAccessVersion(passwordVersion(fixture), fixture)).toBe(true);
    expect(validAccessVersion(passwordVersion(fixture), fixture + "-changed")).toBe(false);
    expect(validAccessVersion("forged", fixture)).toBe(false);
    expect(validAccessVersion(undefined, fixture)).toBe(false);
  });
  it("missing configuration keeps site locked without consulting a database", async () => {
    vi.stubEnv("OWNER_ACCESS_PASSWORD", "");
    vi.stubEnv("OWNER_SESSION_SECRET", "");
    expect((await accessStatus()).unlocked).toBe(false);
    expect(mocks.useSession).not.toHaveBeenCalled();
  });
  it("unlocks with encrypted 24-hour cookie and never sets account identity", async () => {
    setup();
    const update = vi.fn();
    mocks.useSession.mockResolvedValue({ data: {}, update });
    expect((await unlockAccess(fixture)).ok).toBe(true);
    expect(update).toHaveBeenCalledWith({ passwordVersion: passwordVersion(fixture) });
    expect(mocks.useSession).toHaveBeenCalledWith(
      expect.objectContaining({
        maxAge: ACCESS_MAX_AGE,
        cookie: expect.objectContaining({ httpOnly: true, secure: true, partitioned: true }),
      }),
    );
    expect(ACCESS_MAX_AGE).toBe(86400);
  });
  it("wrong password and cross-origin request cannot create a session", async () => {
    setup();
    expect((await unlockAccess("wrong")).ok).toBe(false);
    mocks.getRequest.mockReturnValue(
      new Request("https://example.test/access", { headers: { origin: "https://evil.test" } }),
    );
    expect((await unlockAccess(fixture)).ok).toBe(false);
    expect(mocks.useSession).not.toHaveBeenCalled();
  });
  it("session decoding failures remain locked", async () => {
    setup();
    mocks.useSession.mockRejectedValue(new Error("tampered cookie"));
    expect((await accessStatus()).unlocked).toBe(false);
  });
  it("lock clears the encrypted session", async () => {
    setup();
    const clear = vi.fn();
    mocks.useSession.mockResolvedValue({ clear });
    expect((await lockAccess()).ok).toBe(true);
    expect(clear).toHaveBeenCalled();
  });
  it("private app/API paths require a gate while public integrations/assets remain reachable", () => {
    for (const path of ["/", "/max", "/admin", "/api/max", "/api/jarvis-chat"])
      expect(accessExemptPath(path)).toBe(false);
    for (const path of [
      "/access",
      "/api/public/telegram/webhook",
      "/api/oauth/google/callback",
      "/assets/main.js",
    ])
      expect(accessExemptPath(path)).toBe(true);
  });
});
