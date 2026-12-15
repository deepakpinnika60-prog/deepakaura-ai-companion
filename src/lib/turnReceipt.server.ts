/**
 * Server-signed proof of a chat turn. The chat route issues one per signed-in turn, recording
 * whether the turn was private; learning only accepts a prompt that carries a valid non-private
 * receipt for the same user, so a private turn can never be relabelled later by the client.
 */
const enc = new TextEncoder();
const b64u = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const MAX_AGE_MS = 30 * 24 * 3600_000;

async function hmac(payload: string): Promise<string | null> {
  const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) return null; // no signing secret: issue nothing and accept nothing
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", key, enc.encode(`aura-turn-v1|${payload}`)));
}

/** Same normalisation on issue and verify: trimmed, first 8000 characters. */
async function promptDigest(prompt: string): Promise<string> {
  return b64u(await crypto.subtle.digest("SHA-256", enc.encode(prompt.trim().slice(0, 8000)))).slice(0, 22);
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function issueTurnReceipt(input: { userId: string; prompt: string; privateTurn: boolean; now?: number }): Promise<string | null> {
  const at = input.now ?? Date.now();
  const flag = input.privateTurn ? "1" : "0";
  const digest = await promptDigest(input.prompt);
  const sig = await hmac(`${input.userId}|${flag}|${at}|${digest}`);
  return sig ? `v1.${flag}.${at}.${digest}.${sig}` : null;
}

export type ReceiptCheck = { ok: true; issuedAt: number } | { ok: false; reason: "malformed" | "signature" | "private" | "prompt" | "expired" };

export async function verifyTurnReceipt(receipt: string | undefined, input: { userId: string; prompt: string; now?: number }): Promise<ReceiptCheck> {
  const parts = (receipt ?? "").split(".");
  const [version, flag, atText, digest, sig] = parts;
  const at = Number(atText);
  if (parts.length !== 5 || version !== "v1" || (flag !== "0" && flag !== "1") || !Number.isSafeInteger(at) || !digest || !sig) return { ok: false, reason: "malformed" };
  const expected = await hmac(`${input.userId}|${flag}|${at}|${digest}`);
  if (!expected || !sameText(expected, sig)) return { ok: false, reason: "signature" };
  if (flag === "1") return { ok: false, reason: "private" };
  const now = input.now ?? Date.now();
  if (at > now + 60_000 || now - at > MAX_AGE_MS) return { ok: false, reason: "expired" };
  if (!sameText(await promptDigest(input.prompt), digest)) return { ok: false, reason: "prompt" };
  return { ok: true, issuedAt: at };
}
