import { afterEach, describe, expect, it, vi } from "vitest";
import { beginConnect, exchangeCode } from "../mcpClient.server";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("GitHub plugin OAuth", () => {
  it("uses official authorization with state and PKCE without returning the app secret", async () => {
    vi.stubEnv("GITHUB_OAUTH_CLIENT_ID", "test-client");
    vi.stubEnv("GITHUB_OAUTH_CLIENT_SECRET", "test-secret");
    const result = await beginConnect("https://api.githubcopilot.com/mcp/", "https://deepakaura.lovable.app/api/mcp/callback", "test-state");
    expect(result.kind).toBe("oauth");
    if (result.kind !== "oauth") throw new Error("Expected authorization");
    const url = new URL(result.authorizationUrl);
    expect(url.origin).toBe("https://github.com");
    expect(url.searchParams.get("state")).toBe("test-state");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.secret.client_secret).toBeUndefined();
  });

  it("rejects GitHub OAuth errors returned with HTTP 200", async () => {
    vi.stubEnv("GITHUB_OAUTH_CLIENT_SECRET", "test-secret");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: "bad_verification_code" })));
    await expect(exchangeCode({ provider: "github", token_endpoint: "https://github.com/login/oauth/access_token" }, { client_id: "test-client" }, "invalid-code")).rejects.toThrow("Sign-in was not accepted");
  });

  it("never sends GitHub credentials to another token endpoint", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(exchangeCode({ provider: "github", token_endpoint: "https://example.com/token" }, {}, "code")).rejects.toThrow("Invalid GitHub");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});