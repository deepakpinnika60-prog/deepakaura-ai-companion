import { afterEach, describe, expect, it, vi } from "vitest";
import { beginConnect, exchangeCode, withSession } from "../mcpClient.server";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
const setup = () => {
  vi.stubEnv("CANVA_OAUTH_CLIENT_ID", "canva-client");
  vi.stubEnv("CANVA_OAUTH_CLIENT_SECRET", "canva-secret");
};
const meta = { provider: "canva" as const, token_endpoint: "https://api.canva.com/auth/v1/oauth/token", redirect_uri: "https://deepakaura.lovable.app/api/mcp/callback" };

describe("Canva plugin OAuth", () => {
  it.each(["https://api.canva.com/connect/v1/mcp", "https://mcp.canva.com/mcp"])("uses registered OAuth and PKCE for %s without exposing the secret", async (endpoint) => {
    setup();
    const result = await beginConnect(endpoint, meta.redirect_uri, "canva-state");
    if (result.kind !== "oauth") throw new Error("Expected OAuth");
    const url = new URL(result.authorizationUrl);
    expect(url.origin + url.pathname).toBe("https://www.canva.com/api/oauth/authorize");
    expect(url.searchParams.get("state")).toBe("canva-state");
    expect(url.searchParams.get("redirect_uri")).toBe(meta.redirect_uri);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.secret.client_secret).toBeUndefined();
    expect(result.authorizationUrl).not.toContain("canva-secret");
    expect(result.meta.provider).toBe("canva");
  });

  it("exchanges codes using server-only Basic credentials and preserves PKCE", async () => {
    setup();
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ access_token: "test-token", refresh_token: "test-refresh", expires_in: 3600 }));
    vi.stubGlobal("fetch", fetchMock);
    const tokens = await exchangeCode(meta, { client_id: "canva-client", verifier: "test-verifier" }, "test-code");
    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toBe(meta.token_endpoint);
    expect(request.headers.Authorization).toBe(`Basic ${btoa("canva-client:canva-secret")}`);
    expect(request.body.get("code_verifier")).toBe("test-verifier");
    expect(request.body.get("redirect_uri")).toBe(meta.redirect_uri);
    expect(request.body.has("client_secret")).toBe(false);
    expect(tokens.verifier).toBeUndefined();
    expect(tokens.access_token).toBe("test-token");
  });

  it("rejects token endpoints on other hosts before any request", async () => {
    setup();
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    await expect(exchangeCode({ ...meta, token_endpoint: "https://example.com/token" }, {}, "code")).rejects.toThrow("Invalid Canva");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never sends Canva access tokens to another MCP host", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    await expect(withSession("https://example.com/mcp", meta, { access_token: "test-token" }, async () => null)).rejects.toThrow("Invalid Canva app");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refreshes expired tokens with Basic authentication before MCP initialization", async () => {
    setup();
    const fetchMock = vi.fn().mockImplementation(async (url, request) => {
      if (url === meta.token_endpoint) {
        expect(request.body.get("grant_type")).toBe("refresh_token");
        expect(request.headers.Authorization).toBe(`Basic ${btoa("canva-client:canva-secret")}`);
        return Response.json({ access_token: "fresh-token", expires_in: 3600 });
      }
      expect(url).toBe("https://api.canva.com/connect/v1/mcp");
      expect(request.headers.Authorization).toBe("Bearer fresh-token");
      const rpc = JSON.parse(request.body);
      return Response.json({ jsonrpc: "2.0", id: rpc.id, result: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await withSession("https://mcp.canva.com/mcp", meta, { client_id: "canva-client", refresh_token: "test-refresh", expires_at: 1 }, async () => "ok");
    expect(result.refreshed).toBe(true);
    expect(result.value).toBe("ok");
    expect(result.secret.refresh_token).toBe("test-refresh");
  });
});