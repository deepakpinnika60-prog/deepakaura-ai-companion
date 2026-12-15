import { createFileRoute } from "@tanstack/react-router";

/**
 * Sign-up and forgot-password via 6-digit codes e-mailed through Resend.
 * The code never reaches the browser; the server keeps only keyed hashes (aura_otp_challenges)
 * so wrong tries are counted and a used code cannot be replayed.
 */
async function sendCode(email: string, code: string, kind: "signup" | "reset") {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const heading = kind === "signup" ? "Confirm your email" : "Reset your password";
  const line = kind === "signup" ? "Use this code to finish creating your AURA account." : "Use this code to reset your AURA password.";
  const html = `<div style="font-family:Georgia,serif;max-width:480px;margin:0 auto;padding:32px;background:#ffffff;color:#1c1c1e"><p style="letter-spacing:4px;font-size:12px;color:#b87333;margin:0">AURA</p><h1 style="font-size:24px;margin:12px 0">${heading}</h1><p style="font-family:Arial,sans-serif;font-size:15px;color:#444">${line}</p><p style="font-size:34px;letter-spacing:10px;font-weight:bold;margin:24px 0">${code}</p><p style="font-family:Arial,sans-serif;font-size:13px;color:#777">The code expires in 10 minutes. If you didn't ask for it, ignore this email.</p></div>`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ from: "AURA <auth@auramax.space>", to: [email], subject: `${code} is your AURA code`, html, text: `${heading}\n\n${line}\n\nCode: ${code}\n\nExpires in 10 minutes.` }),
  });
  if (!res.ok) console.warn("[aura] resend failed", res.status, await res.text());
  return res.ok;
}
const TTL_SECONDS = 10 * 60;
const MAX_ATTEMPTS = 5;
/** Owner-approved app-level cap: at most 5 codes per e-mail address per hour. */
const MAX_CODES_PER_HOUR = 5;
const TOO_MANY = "Too many codes requested for this email. Try again in an hour.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EXPIRED = "Code expired or too many wrong tries. Request a new one.";

const enc = new TextEncoder();
const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/=+$/, "");

/** One-way keyed hash: the database never holds an e-mail address or a code. Null when no server secret is set. */
async function sign(payload: string): Promise<string | null> {
  const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) return null;
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(await crypto.subtle.sign("HMAC", key, enc.encode(`aura-otp-v2|${payload}`)));
}
const newCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, "0");

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const unavailable = () => json({ error: "Verification is unavailable right now. Try again in a moment." }, 503);

/**
 * Codes live server-side as hashes: each expires after 10 minutes, locks after 5 wrong tries
 * (counted atomically in the database) and works once. The ticket is only the challenge id.
 */
async function startChallenge(kind: "signup" | "reset", email: string, code: string): Promise<string | "limited" | null> {
  const id = crypto.randomUUID();
  const [emailHash, codeHash] = await Promise.all([sign(`email|${email}`), sign(`code|${kind}|${email}|${code}|${id}`)]);
  if (!emailHash || !codeHash) return null;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("aura_otp_start", { p_id: id, p_kind: kind, p_email_hash: emailHash, p_code_hash: codeHash, p_ttl_seconds: TTL_SECONDS, p_max_recent: MAX_CODES_PER_HOUR, p_window_seconds: 3600 });
  if (error) { console.warn("[aura] otp start failed", error.message); return null; }
  if (data !== true) return "limited";
  return id;
}

async function checkChallenge(kind: "signup" | "reset", email: string, code: string, ticket: string): Promise<"ok" | "invalid" | "expired" | "unavailable"> {
  if (code.length !== 6 || !UUID.test(ticket)) return "expired";
  const [emailHash, codeHash] = await Promise.all([sign(`email|${email}`), sign(`code|${kind}|${email}|${code}|${ticket}`)]);
  if (!emailHash || !codeHash) return "unavailable";
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("aura_otp_check", { p_id: ticket, p_kind: kind, p_email_hash: emailHash, p_code_hash: codeHash, p_max_attempts: MAX_ATTEMPTS });
  if (error) { console.warn("[aura] otp check failed", error.message); return "unavailable"; }
  return data === "ok" ? "ok" : data === "invalid" ? "invalid" : "expired";
}

async function findUserId(email: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const u = data.users.find((x) => x.email?.toLowerCase() === email);
    if (u) return u.id;
    if (data.users.length < 1000) break;
  }
  return null;
}

export const Route = createFileRoute("/api/auth-otp")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: { action?: string; email?: string; code?: string; ticket?: string; password?: string };
        try { body = await request.json(); } catch { return json({ error: "Invalid request" }, 400); }
        if (!body || typeof body !== "object") return json({ error: "Invalid request" }, 400);
        const email = (body.email ?? "").trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email ID." }, 400);

        if (body.action === "signup-send") {
          if (await findUserId(email)) return json({ error: "Account already exists. Please sign in." }, 409);
          const code = newCode();
          const ticket = await startChallenge("signup", email, code);
          if (!ticket) return unavailable();
          if (ticket === "limited") return json({ error: TOO_MANY }, 429);
          if (!(await sendCode(email, code, "signup"))) return json({ error: "Could not send the code email. Try again." }, 502);
          return json({ ticket });
        }

        if (body.action === "signup") {
          if ((body.password ?? "").length < 6) return json({ error: "Password must be at least 6 characters." }, 400);
          const result = await checkChallenge("signup", email, (body.code ?? "").replace(/\D/g, ""), body.ticket ?? "");
          if (result === "unavailable") return unavailable();
          if (result === "expired") return json({ error: EXPIRED }, 400);
          if (result === "invalid") return json({ error: "Invalid code." }, 400);
          if (await findUserId(email)) return json({ error: "Account already exists. Please sign in." }, 409);
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { error } = await supabaseAdmin.auth.admin.createUser({ email, password: body.password, email_confirm: true });
          if (error) { console.warn("[aura] signup failed", error.message); return json({ error: "Could not create the account. Request a new code and try again." }, 400); }
          return json({ ok: true });
        }

        if (body.action === "send") {
          const code = newCode();
          // A challenge is recorded either way, so the reply does not reveal whether the account exists.
          const ticket = await startChallenge("reset", email, code);
          if (!ticket) return unavailable();
          if (ticket === "limited") return json({ error: TOO_MANY }, 429);
          if (await findUserId(email)) {
            if (!(await sendCode(email, code, "reset"))) return json({ error: "Could not send the code email. Try again." }, 502);
          }
          return json({ ticket });
        }

        if (body.action === "verify") {
          const result = await checkChallenge("reset", email, (body.code ?? "").replace(/\D/g, ""), body.ticket ?? "");
          if (result === "unavailable") return unavailable();
          if (result === "expired") return json({ error: EXPIRED }, 400);
          if (result === "invalid") return json({ error: "Invalid code." }, 400);
          return json({ resetTicket: body.ticket });
        }

        if (body.action === "reset") {
          if ((body.password ?? "").length < 6) return json({ error: "Password must be at least 6 characters." }, 400);
          const ticket = body.ticket ?? "";
          const emailHash = await sign(`email|${email}`);
          if (!emailHash) return unavailable();
          if (!UUID.test(ticket)) return json({ error: "Session expired. Request a new code." }, 400);
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          // Single use: the verified challenge is consumed before the password changes, so it cannot be replayed.
          const done = await supabaseAdmin.rpc("aura_otp_finish", { p_id: ticket, p_email_hash: emailHash });
          if (done.error) return unavailable();
          if (done.data !== true) return json({ error: "Session expired. Request a new code." }, 400);
          const userId = await findUserId(email);
          if (!userId) return json({ error: "Account not found." }, 404);
          const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, { password: body.password });
          if (error) return json({ error: "Could not update password." }, 500);
          return json({ ok: true });
        }
        return json({ error: "Unknown action" }, 400);
      },
    },
  },
});
