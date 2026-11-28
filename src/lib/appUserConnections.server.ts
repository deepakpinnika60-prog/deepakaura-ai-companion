/**
 * Each AURA user's own Google connections: the gateway connection key, stored encrypted (AES-GCM,
 * WebCrypto so it runs on Workers), plus signed return-page states for the connect flow.
 */
import { GOOGLE_APPS, type GoogleAppId } from "@/lib/googleApps";

export const GATEWAY_BASE_URL = "https://connector-gateway.lovable.dev";
const ID = ["https://www.googleapis.com/auth/userinfo.email", "https://www.googleapis.com/auth/userinfo.profile"];
export const GOOGLE_SCOPES: Record<GoogleAppId, string[]> = {
  google_mail: [...ID, "https://www.googleapis.com/auth/gmail.readonly", "https://www.googleapis.com/auth/gmail.compose"],
  google_calendar: [...ID, "https://www.googleapis.com/auth/calendar.events"],
  google_drive: [...ID, "https://www.googleapis.com/auth/drive.readonly", "https://www.googleapis.com/auth/drive.file"],
};
export const clientKey = (id: GoogleAppId) => process.env[`${id.toUpperCase()}_APP_USER_CONNECTOR_CLIENT_API_KEY`];
/** Direct Google sign-in with the project's own OAuth client (survives workspace moves). */
export const directGoogle = () => !!(process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET);
export const googleReady = () => GOOGLE_APPS.filter((a) => directGoogle() || !!clientKey(a.id)).map((a) => a.id);
export const GOOGLE_REDIRECT = () => process.env.GOOGLE_OAUTH_REDIRECT_URI || "https://auramax.space/api/oauth/google/callback";
export const DIRECT_PREFIX = "goog:";
export function googleAuthUrl(app: GoogleAppId, state: string) {
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.searchParams.set("client_id", process.env.GOOGLE_OAUTH_CLIENT_ID!);
  u.searchParams.set("redirect_uri", GOOGLE_REDIRECT());
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", GOOGLE_SCOPES[app].join(" "));
  u.searchParams.set("access_type", "offline");
  u.searchParams.set("prompt", "consent");
  u.searchParams.set("include_granted_scopes", "true");
  u.searchParams.set("state", state);
  return u.toString();
}
async function googleToken(params: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...params, client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!, client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET! }) });
  const d = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error?: string };
  if (!res.ok || !d.access_token) throw new Error(d.error === "invalid_grant" ? "reconnect_required" : `google_token_${d.error ?? res.status}`);
  return d;
}
export async function exchangeGoogleCode(code: string) {
  const d = await googleToken({ grant_type: "authorization_code", code, redirect_uri: GOOGLE_REDIRECT() });
  if (!d.refresh_token) throw new Error("no_refresh_token");
  return d.refresh_token;
}
export async function googleAccessToken(refresh: string) {
  return (await googleToken({ grant_type: "refresh_token", refresh_token: refresh })).access_token!;
}

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function secret(): Uint8Array<ArrayBuffer> {
  const raw = process.env.APP_USER_CONNECTION_KEY_SECRET;
  if (!raw) throw new Error("APP_USER_CONNECTION_KEY_SECRET is not set");
  return unb64(raw);
}
async function aes() { return crypto.subtle.importKey("raw", secret(), "AES-GCM", false, ["encrypt", "decrypt"]); }

export async function encryptConnectionKey(plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aes(), new TextEncoder().encode(plain)));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return b64(out);
}
export async function decryptConnectionKey(stored: string): Promise<string> {
  const buf = unb64(stored);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.slice(0, 12) }, await aes(), buf.slice(12));
  return new TextDecoder().decode(pt);
}

async function admin() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin; }
export async function saveConnectionKeyForUser(userId: string, connectorId: string, key: string) {
  const { error } = await (await admin()).from("app_user_connections").upsert(
    { user_id: userId, connector_id: connectorId, connection_key_ciphertext: await encryptConnectionKey(key), updated_at: new Date().toISOString() },
    { onConflict: "user_id,connector_id" });
  if (error) throw error;
}
export async function getConnectionKeyForUser(userId: string, connectorId: string): Promise<string | null> {
  const { data } = await (await admin()).from("app_user_connections").select("connection_key_ciphertext").eq("user_id", userId).eq("connector_id", connectorId).maybeSingle();
  return data ? decryptConnectionKey(data.connection_key_ciphertext) : null;
}
export async function connectedGoogleApps(userId: string): Promise<GoogleAppId[]> {
  const { data } = await (await admin()).from("app_user_connections").select("connector_id").eq("user_id", userId);
  const ready = googleReady();
  return (data ?? []).map((r) => r.connector_id as GoogleAppId).filter((c) => ready.includes(c));
}
export async function deleteConnection(userId: string, connectorId: string) {
  await (await admin()).from("app_user_connections").delete().eq("user_id", userId).eq("connector_id", connectorId);
}

/** Return-page state: user + product + 10-minute expiry, signed, so only the user who started can finish. */
async function sign(msg: string) {
  const k = await crypto.subtle.importKey("raw", secret(), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`google-return:${msg}`)));
  return Array.from(s.slice(0, 16)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function makeReturnState(userId: string, connector: GoogleAppId, now = Date.now()) {
  const body = `${userId}.${connector}.${Math.floor((now + 10 * 60_000) / 1000)}`;
  return `${body}.${await sign(body)}`;
}
export async function readReturnState(state: string, now = Date.now()): Promise<{ userId: string; connector: GoogleAppId } | null> {
  const m = /^([0-9a-f-]{36})\.(google_mail|google_calendar|google_drive)\.(\d+)\.([0-9a-f]{32})$/.exec(state);
  if (!m || Number(m[3]) * 1000 < now) return null;
  if ((await sign(`${m[1]}.${m[2]}.${m[3]}`)) !== m[4]) return null;
  return { userId: m[1], connector: m[2] as GoogleAppId };
}
