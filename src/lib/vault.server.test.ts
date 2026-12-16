import { describe, it, expect } from "vitest";
import { applyVaultKeys } from "./vault.server";

describe("vault bridge", () => {
  it("project secrets win over vault values", () => {
    const env: Record<string, string | undefined> = { GROQ_API_KEY: "project" };
    applyVaultKeys({ GROQ_API_KEY: "vault", TAVILY_API_KEY: "t" }, env);
    expect(env["GROQ_API_KEY"]).toBe("project");
    expect(env["TAVILY_API_KEY"]).toBe("t");
  });
  it("vault can never overwrite its own connection settings", () => {
    const env: Record<string, string | undefined> = {};
    applyVaultKeys({ AURA_VAULT_TOKEN: "x", AURA_VAULT_TOKEN_LITE: "y" }, env);
    expect(env["AURA_VAULT_TOKEN_LITE"]).toBeUndefined();
    expect(env["AURA_VAULT_TOKEN"]).toBeUndefined();
  });
});

describe("vault failures", () => {
  it("reports a refused token and does not ask again on the next request", async () => {
    const { vi } = await import("vitest");
    vi.resetModules();
    vi.stubEnv("AURA_VAULT_URL", "https://vault.example"); vi.stubEnv("AURA_VAULT_TOKEN", "old"); vi.stubEnv("AURA_VAULT_TOKEN_LITE", "");
    const request = vi.fn(async () => new Response('{"status":"error"}', { status: 401 }));
    vi.stubGlobal("fetch", request);
    const vault = await import("./vault.server");
    await vault.ensureVaultKeys();
    expect(vault.vaultProblem()).toBe("refused");
    const calls = request.mock.calls.length;
    await vault.ensureVaultKeys();
    expect(request.mock.calls.length).toBe(calls);
    vi.unstubAllEnvs(); vi.unstubAllGlobals();
  });
});
