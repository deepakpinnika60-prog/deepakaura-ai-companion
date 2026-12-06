import { z } from "zod";
import { LIVE_RECOVERY } from "./auraLiveRecovery";

export type LiveTier = "lite" | "ultra";
export type LiveCredential = { slot: string; key: string };
export function liveCredentials(env: Record<string, string | undefined>, tier: LiveTier): LiveCredential[] {
  const order = tier === "ultra"
    ? ["GEMINI_API_KEY", "GEMINI_API_KEY_FALLBACK", "LITE_GEMINI_API_KEY"]
    : ["LITE_GEMINI_API_KEY", "GEMINI_API_KEY_FALLBACK", "GEMINI_API_KEY"];
  const seen = new Set<string>();
  return order.flatMap(slot => {
    const key = env[slot]?.trim();
    if (!key || seen.has(key)) return [];
    seen.add(key);
    return [{ slot, key }];
  });
}

const receiptSchema = z.object({
  id: z.string().uuid(),
  owner: z.string(), expires: z.number(), tier: z.enum(["lite", "ultra"]),
  slot: z.string(), failed: z.array(z.string()).max(3), reconnects: z.number().int().min(0).max(LIVE_RECOVERY.maxReconnects),
});
export type LiveReceipt = z.infer<typeof receiptSchema>;
const encoder = new TextEncoder();
async function signingKey(secret: string) {
  return crypto.subtle.importKey("raw", encoder.encode(`aura-live-receipt-v1:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
function base64(bytes: Uint8Array): string { return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, ""); }
function decode(text: string): Uint8Array<ArrayBuffer> { return Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0)); }
export async function signLiveReceipt(receipt: LiveReceipt, secret: string): Promise<string> {
  const payload = base64(encoder.encode(JSON.stringify(receipt)));
  const signature = await crypto.subtle.sign("HMAC", await signingKey(secret), encoder.encode(payload));
  return `${payload}.${base64(new Uint8Array(signature))}`;
}
export async function verifyLiveReceipt(ticket: string, secret: string, owner: string, now = Date.now()): Promise<LiveReceipt | null> {
  try {
    if (ticket.length > 2000) return null;
    const [payload, signature, extra] = ticket.split(".");
    if (!payload || !signature || extra) return null;
    if (!await crypto.subtle.verify("HMAC", await signingKey(secret), decode(signature), encoder.encode(payload))) return null;
    const parsed = receiptSchema.safeParse(JSON.parse(new TextDecoder().decode(decode(payload))));
    if (!parsed.success || parsed.data.owner !== owner || parsed.data.expires <= now || parsed.data.expires > now + LIVE_RECOVERY.sessionMs) return null;
    return parsed.data;
  } catch { return null; }
}

/** Only quota/auth/provider failures try another credential; invalid setups must not cycle keys. */
export function retryLiveToken(status: number): boolean { return status === 429 || status === 401 || status === 403 || status >= 500; }

export async function mintLiveToken(credentials: LiveCredential[], setup: unknown | ((slot: string) => unknown), signal: AbortSignal, fetcher: typeof fetch = fetch): Promise<{ token?: string; slot?: string; failed: string[]; fatal?: boolean }> {
  const failed: string[] = [];
  for (const credential of credentials) {
    if (signal.aborted) break;
    try {
      const now = Date.now();
      const response = await fetcher("https://generativelanguage.googleapis.com/v1alpha/auth_tokens", {
        method: "POST", signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]), redirect: "manual",
        headers: { "Content-Type": "application/json", "x-goog-api-key": credential.key },
        body: JSON.stringify({ uses: 1, expireTime: new Date(now + LIVE_RECOVERY.sessionMs).toISOString(), newSessionExpireTime: new Date(now + 2 * 60_000).toISOString(), bidiGenerateContentSetup: typeof setup === "function" ? setup(credential.slot) : setup }),
      });
      const data = await response.json().catch(() => null) as { name?: unknown } | null;
      if (response.ok && typeof data?.name === "string" && data.name) return { token: data.name, slot: credential.slot, failed };
      console.warn("[aura-live] token attempt", credential.slot, response.status);
      failed.push(credential.slot);
      if (!retryLiveToken(response.status)) return { failed, fatal: true };
    } catch {
      failed.push(credential.slot);
    }
  }
  return { failed, fatal: false };
}