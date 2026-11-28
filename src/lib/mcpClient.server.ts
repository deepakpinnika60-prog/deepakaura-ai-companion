/**
 * AURA MCP client (server-only).
 * Connects a signed-in AURA user to any remote MCP server over Streamable HTTP,
 * using OAuth 2.1 discovery + dynamic client registration + PKCE, so no
 * per-app developer keys are needed. Tokens are AES-GCM encrypted at rest.
 */

import { publicApiPlugin } from "./publicApiPlugins";

export type McpTool = {
  name: string;
  title?: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  readOnly: boolean;
};

export type AuthMeta = {
  provider?: "github" | "canva";
  token_endpoint?: string;
  authorization_endpoint?: string;
  resource?: string;
  redirect_uri?: string;
};

export type SecretBlob = {
  client_id?: string;
  client_secret?: string;
  verifier?: string;
  access_token?: string;
  refresh_token?: string;
  expires_at?: number;
  api_key?: string;
};

// ── encryption ───────────────────────────────────────────────────────────
async function aesKey() {
  const raw = process.env.MCP_TOKEN_SECRET;
  if (!raw) throw new Error("MCP_TOKEN_SECRET is not set");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (u: Uint8Array) => b64(u).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export async function sealSecret(blob: SecretBlob): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(), new TextEncoder().encode(JSON.stringify(blob))),
  );
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return b64(out);
}
export async function openSecret(stored: string | null | undefined): Promise<SecretBlob> {
  if (!stored) return {};
  const buf = unb64(stored);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.slice(0, 12) }, await aesKey(), buf.slice(12));
  return JSON.parse(new TextDecoder().decode(pt)) as SecretBlob;
}

export function randomToken(bytes = 32) {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}
async function pkceChallenge(verifier: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return b64url(new Uint8Array(d));
}

export function assertSafeUrl(raw: string): URL {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    throw new Error("That doesn't look like a valid link.");
  }
  if (u.protocol !== "https:") throw new Error("App links must start with https://");
  const h = u.hostname;
  if (h === "localhost" || /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h.endsWith(".internal")) {
    throw new Error("Private network links are not allowed.");
  }
  return u;
}

async function getJson(url: string): Promise<Record<string, unknown> | null> {
  try {
    const r = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    return (await r.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

// ── JSON-RPC over Streamable HTTP ────────────────────────────────────────
class AuthRequired extends Error {
  constructor(public wwwAuth: string | null) {
    super("auth_required");
  }
}

async function parseRpc(res: Response, id: number): Promise<unknown> {
  const ct = res.headers.get("content-type") ?? "";
  const text = await res.text();
  let msg: { id?: number; result?: unknown; error?: { message?: string } } | null = null;
  if (ct.includes("text/event-stream")) {
    for (const line of text.split(/\r?\n/)) {
      if (!line.startsWith("data:")) continue;
      try {
        const m = JSON.parse(line.slice(5).trim());
        if (m?.id === id) msg = m;
      } catch {
        /* skip */
      }
    }
  } else if (text) {
    msg = JSON.parse(text);
  }
  if (!msg) throw new Error("The app sent an empty reply.");
  if (msg.error) throw new Error(msg.error.message ?? "The app returned an error.");
  return msg.result;
}

async function session(url: string, token?: string, apiKey?: string) {
  url = canvaUrl(url);
  let sid: string | null = null;
  let n = 0;
  const call = async (method: string, params?: unknown, notify = false) => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2025-06-18",
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (apiKey) {
      headers["Lovable-API-Key"] = apiKey;
      headers["X-API-Key"] = apiKey;
      if (!token) headers.Authorization = `Bearer ${apiKey}`;
    }
    if (sid) headers["Mcp-Session-Id"] = sid;
    const id = ++n;
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(notify ? { jsonrpc: "2.0", method, params } : { jsonrpc: "2.0", id, method, params }),
      signal: AbortSignal.timeout(url === "https://api.canva.com/connect/v1/mcp" ? 60000 : 25000),
    });
    if (res.status === 401) throw new AuthRequired(res.headers.get("www-authenticate"));
    if (!res.ok && res.status !== 202) throw new Error(`The app replied with error ${res.status}.`);
    sid = res.headers.get("mcp-session-id") ?? sid;
    if (notify) return null;
    return parseRpc(res, id);
  };
  await call("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "AURA", version: "1.0.0" },
  });
  await call("notifications/initialized", undefined, true).catch(() => null);
  return call;
}

function mapTools(result: unknown): McpTool[] {
  const list = ((result as { tools?: unknown[] })?.tools ?? []) as Array<Record<string, unknown>>;
  return list.map((t) => {
    const ann = (t.annotations ?? {}) as { readOnlyHint?: boolean; title?: string };
    return {
      name: String(t.name),
      title: (t.title as string) ?? ann.title,
      description: typeof t.description === "string" ? t.description.slice(0, 400) : undefined,
      inputSchema: (t.inputSchema as Record<string, unknown>) ?? undefined,
      readOnly: ann.readOnlyHint === true,
    };
  });
}

// ── OAuth discovery ──────────────────────────────────────────────────────
async function discoverAuth(url: URL, wwwAuth: string | null) {
  let prm: Record<string, unknown> | null = null;
  const m = wwwAuth?.match(/resource_metadata="([^"]+)"/);
  if (m) prm = await getJson(m[1]);
  const path = url.pathname.replace(/\/$/, "");
  if (!prm) prm = await getJson(`${url.origin}/.well-known/oauth-protected-resource${path}`);
  if (!prm) prm = await getJson(`${url.origin}/.well-known/oauth-protected-resource`);
  const issuer = ((prm?.authorization_servers as string[] | undefined)?.[0] ?? url.origin).replace(/\/$/, "");
  const iu = new URL(issuer);
  const ip = iu.pathname.replace(/\/$/, "");
  const candidates = [
    `${iu.origin}/.well-known/oauth-authorization-server${ip}`,
    `${iu.origin}/.well-known/openid-configuration${ip}`,
    `${issuer}/.well-known/openid-configuration`,
    `${iu.origin}/.well-known/oauth-authorization-server`,
  ];
  let as: Record<string, unknown> | null = null;
  for (const c of candidates) {
    as = await getJson(c);
    if (as?.authorization_endpoint) break;
  }
  if (!as?.authorization_endpoint || !as.token_endpoint) {
    throw new Error("This app doesn't support sign-in from AURA yet.");
  }
  return {
    resource: (prm?.resource as string) ?? url.toString(),
    authorization_endpoint: as.authorization_endpoint as string,
    token_endpoint: as.token_endpoint as string,
    registration_endpoint: as.registration_endpoint as string | undefined,
    scopes: (prm?.scopes_supported as string[] | undefined) ?? undefined,
  };
}

/** Try to connect. Returns tools if no sign-in is needed, else an authorization URL. */
/** Connect using a personal API key (for apps that block automatic sign-in). */
export async function connectWithApiKey(rawUrl: string, apiKey: string) {
  const url = assertSafeUrl(rawUrl);
  try {
    const call = await session(url.toString(), undefined, apiKey);
    return listToolsCall(call);
  } catch (e) {
    if (e instanceof AuthRequired) throw new Error("That API key was not accepted. Check it and try again.");
    throw e;
  }
}

export async function beginConnect(rawUrl: string, redirectUri: string, state: string) {
  const url = assertSafeUrl(canvaUrl(rawUrl));
  if (publicApiPlugin(url.toString())) throw new Error("This service is built into AURA chat, not a plugin.");
  if (url.toString() === "https://api.canva.com/connect/v1/mcp") {
    const clientId = process.env.CANVA_OAUTH_CLIENT_ID;
    const clientSecret = process.env.CANVA_OAUTH_CLIENT_SECRET;
    if (!clientId || !clientSecret) throw new Error("Canva sign-in setup is not complete yet.");
    const verifier = randomToken(48);
    const auth = new URL("https://www.canva.com/api/oauth/authorize");
    auth.searchParams.set("response_type", "code");
    auth.searchParams.set("client_id", clientId);
    auth.searchParams.set("redirect_uri", redirectUri);
    auth.searchParams.set("state", state);
    auth.searchParams.set("code_challenge", await pkceChallenge(verifier));
    auth.searchParams.set("code_challenge_method", "S256");
    auth.searchParams.set("scope", "profile:read design:meta:read design:content:read design:content:write folder:read folder:write asset:read asset:write comment:read comment:write");
    return {
      kind: "oauth" as const,
      authorizationUrl: auth.toString(),
      meta: { provider: "canva", token_endpoint: "https://api.canva.com/auth/v1/oauth/token", redirect_uri: redirectUri } as AuthMeta,
      secret: { client_id: clientId, verifier } as SecretBlob,
    };
  }
  // Registered GitHub OAuth apps do not support dynamic client registration.
  // Keep this credential path restricted to GitHub's exact official endpoint.
  if (url.origin === "https://api.githubcopilot.com" && url.pathname === "/mcp/" && !url.search && !url.username && !url.password) {
    const clientId = process.env.GITHUB_OAUTH_CLIENT_ID;
    const clientSecret = process.env.GITHUB_OAUTH_CLIENT_SECRET;
    if (!clientId || !clientSecret) throw new Error("GitHub sign-in setup is not complete yet.");
    const verifier = randomToken(48);
    const auth = new URL("https://github.com/login/oauth/authorize");
    auth.searchParams.set("client_id", clientId);
    auth.searchParams.set("redirect_uri", redirectUri);
    auth.searchParams.set("state", state);
    auth.searchParams.set("scope", "repo read:user");
    auth.searchParams.set("code_challenge", await pkceChallenge(verifier));
    auth.searchParams.set("code_challenge_method", "S256");
    return {
      kind: "oauth" as const,
      authorizationUrl: auth.toString(),
      meta: { provider: "github", token_endpoint: "https://github.com/login/oauth/access_token", redirect_uri: redirectUri } as AuthMeta,
      secret: { client_id: clientId, verifier } as SecretBlob,
    };
  }
  try {
    const call = await session(url.toString());
    const tools = await listToolsCall(call);
    return { kind: "connected" as const, tools };
  } catch (e) {
    if (!(e instanceof AuthRequired)) throw e;
    const d = await discoverAuth(url, e.wwwAuth);
    if (!d.registration_endpoint) throw new Error("api_key_required");
    const reg = await fetch(d.registration_endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        client_name: "AURA",
        redirect_uris: [redirectUri],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!reg.ok) throw new Error("api_key_required");
    const client = (await reg.json()) as { client_id: string; client_secret?: string };
    const verifier = randomToken(48);
    const auth = new URL(d.authorization_endpoint);
    auth.searchParams.set("response_type", "code");
    auth.searchParams.set("client_id", client.client_id);
    auth.searchParams.set("redirect_uri", redirectUri);
    auth.searchParams.set("state", state);
    auth.searchParams.set("code_challenge", await pkceChallenge(verifier));
    auth.searchParams.set("code_challenge_method", "S256");
    auth.searchParams.set("resource", d.resource);
    if (d.scopes?.length) auth.searchParams.set("scope", d.scopes.join(" "));
    return {
      kind: "oauth" as const,
      authorizationUrl: auth.toString(),
      meta: { token_endpoint: d.token_endpoint, resource: d.resource, redirect_uri: redirectUri } as AuthMeta,
      secret: { client_id: client.client_id, client_secret: client.client_secret, verifier } as SecretBlob,
    };
  }
}

async function tokenRequest(meta: AuthMeta, secret: SecretBlob, params: Record<string, string>) {
  const endpoint = meta.token_endpoint;
  if (!endpoint) throw new Error("Missing sign-in endpoint. Connect the app again.");
  if (meta.provider === "github" && endpoint !== "https://github.com/login/oauth/access_token") {
    throw new Error("Invalid GitHub sign-in endpoint.");
  }
  if (meta.provider === "canva" && endpoint !== "https://api.canva.com/auth/v1/oauth/token") {
    throw new Error("Invalid Canva sign-in endpoint.");
  }
  const body = new URLSearchParams({ ...params, client_id: secret.client_id ?? "" });
  const headers: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" };
  if (meta.resource) body.set("resource", meta.resource);
  if (meta.provider === "github") {
    const clientSecret = process.env.GITHUB_OAUTH_CLIENT_SECRET;
    if (!clientSecret) throw new Error("GitHub sign-in setup is not complete yet.");
    body.set("client_secret", clientSecret);
  } else if (meta.provider === "canva") {
    const clientId = process.env.CANVA_OAUTH_CLIENT_ID;
    const clientSecret = process.env.CANVA_OAUTH_CLIENT_SECRET;
    if (!clientId || !clientSecret || secret.client_id !== clientId) throw new Error("Canva sign-in setup has changed. Connect Canva again.");
    headers.Authorization = `Basic ${btoa(`${clientId}:${clientSecret}`)}`;
    body.delete("client_id");
    body.delete("resource");
  } else if (secret.client_secret) body.set("client_secret", secret.client_secret);
  const r = await fetch(endpoint, {
    method: "POST",
    headers,
    body,
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error(`Sign-in could not be completed (${r.status}).`);
  const t = (await r.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string };
  if (t.error || typeof t.access_token !== "string" || !t.access_token) {
    throw new Error("Sign-in was not accepted. Connect the app again.");
  }
  return {
    ...secret,
    verifier: undefined,
    access_token: t.access_token,
    refresh_token: t.refresh_token ?? secret.refresh_token,
    expires_at: t.expires_in ? Date.now() + t.expires_in * 1000 : undefined,
  } as SecretBlob;
}

export function exchangeCode(meta: AuthMeta, secret: SecretBlob, code: string) {
  return tokenRequest(meta, secret, {
    grant_type: "authorization_code",
    code,
    redirect_uri: meta.redirect_uri ?? "",
    code_verifier: secret.verifier ?? "",
  });
}

/** Run an MCP method, refreshing the token once if needed. Returns the (possibly updated) secret. */
export async function withSession<T>(
  url: string,
  meta: AuthMeta,
  secret: SecretBlob,
  fn: (call: (m: string, p?: unknown) => Promise<unknown>) => Promise<T>,
): Promise<{ value: T; secret: SecretBlob; refreshed: boolean }> {
  url = canvaUrl(url);
  assertSafeUrl(url);
  if (meta.provider === "canva" && url !== "https://api.canva.com/connect/v1/mcp") throw new Error("Invalid Canva app endpoint.");
  if (publicApiPlugin(url)) throw new Error("This service is built into AURA chat, not a plugin.");
  let s = secret;
  let refreshed = false;
  if (s.refresh_token && s.expires_at && s.expires_at < Date.now() + 30_000) {
    s = await tokenRequest(meta, s, { grant_type: "refresh_token", refresh_token: s.refresh_token });
    refreshed = true;
  }
  try {
    const call = await session(url, s.access_token, s.api_key);
    return { value: await fn(call), secret: s, refreshed };
  } catch (e) {
    if (e instanceof AuthRequired && s.refresh_token && !refreshed) {
      s = await tokenRequest(meta, s, { grant_type: "refresh_token", refresh_token: s.refresh_token });
      const call = await session(url, s.access_token);
      return { value: await fn(call), secret: s, refreshed: true };
    }
    if (e instanceof AuthRequired) throw new Error("reconnect_required");
    throw e;
  }
}

/** Preserve existing Canva connections while using the current registered-app transport. */
function canvaUrl(raw: string): string {
  const url = new URL(raw);
  if (url.toString() === "https://mcp.canva.com/mcp") return "https://api.canva.com/connect/v1/mcp";
  return raw;
}

export async function listToolsCall(call: (m: string, p?: unknown) => Promise<unknown>): Promise<McpTool[]> {
  const tools = new Map<string, McpTool>();
  const cursors = new Set<string>();
  let cursor: string | undefined;
  do {
    const result = await call("tools/list", cursor ? { cursor } : {});
    for (const tool of mapTools(result)) tools.set(tool.name, tool);
    const next = (result as { nextCursor?: unknown })?.nextCursor;
    cursor = typeof next === "string" && next ? next : undefined;
    if (cursor && cursors.has(cursor)) throw new Error("The app repeated its actions page. Please reconnect and try again.");
    if (cursor) cursors.add(cursor);
  } while (cursor);
  return [...tools.values()];
}

export function toolResultText(result: unknown): string {
  const r = result as { content?: Array<{ type: string; text?: string }>; structuredContent?: unknown; isError?: boolean };
  const parts = (r?.content ?? []).filter((c) => c.type === "text" && c.text).map((c) => c.text);
  let out = parts.join("\n");
  if (!out && r?.structuredContent) out = JSON.stringify(r.structuredContent);
  return (r?.isError ? "Error: " : "") + (out || "(no text result)");
}
