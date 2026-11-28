/** Seals a paused MAX browser session so the report only carries ciphertext (AES-GCM, server-only key, owner-bound, 2h expiry). */
export type SealedSession = { endpoint: string; url: string; history: string[] };
const TTL_MS = 2 * 60 * 60_000;
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function key() {
  const base = process.env["MAX_SEAL_SECRET"] || process.env["SUPABASE_SERVICE_ROLE_KEY"] || "";
  if (!base) throw new Error("seal key missing");
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`aura-max-resume:${base}`));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function sealSession(s: SealedSession, uid: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify({ ...s, uid, exp: Date.now() + TTL_MS }));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), data));
  return `${b64(iv)}.${b64(ct)}`;
}

/** Null when tampered, expired or sealed for another user. */
export async function openSession(sealed: string, uid: string): Promise<SealedSession | null> {
  try {
    const [iv, ct] = sealed.split(".");
    if (!iv || !ct) return null;
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await key(), unb64(ct));
    const o = JSON.parse(new TextDecoder().decode(pt)) as SealedSession & { uid: string; exp: number };
    if (o.uid !== uid || o.exp < Date.now() || typeof o.endpoint !== "string") return null;
    return { endpoint: o.endpoint, url: String(o.url ?? ""), history: Array.isArray(o.history) ? o.history.map(String).slice(-12) : [] };
  } catch { return null; }
}
