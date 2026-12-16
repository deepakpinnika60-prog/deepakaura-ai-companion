import { keepConversationScript } from "@/lib/scriptDrift";
import { createFileRoute } from "@tanstack/react-router";
import { getRequestUser, signInRequired } from "@/lib/requestAuth.server";
import { readJson, BODY_LIMITS } from "@/lib/requestGuard.server";
import { addressesIn } from "@/lib/chatMail";

const json = (d: unknown, status = 200) => Response.json(d, { status });

// "Send an email to … saying …" typed in chat: AURA writes it and sends it from the user's own Gmail.
export const Route = createFileRoute("/api/chat-mail")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await getRequestUser(request);
        if (!user) return signInRequired();
        const body = (await readJson(request, BODY_LIMITS.small)) as { text?: string } | null;
        const text = String(body?.text ?? "").trim().slice(0, 4000);
        const allowed = addressesIn(text);
        if (!allowed.length) return json({ error: "Write the email address you want me to send to." }, 400);

        const { getConnectionKeyForUser } = await import("@/lib/appUserConnections.server");
        if (!(await getConnectionKeyForUser(user.userId, "google_mail"))) return json({ error: "Connect your Gmail first.", needsGoogle: true }, 409);

        const { fleetStream } = await import("@/lib/auraFleet.server");
        let raw = "";
        for await (const d of fleetStream({ messages: [
          { role: "system", content: `You turn a chat request into one email. Return only JSON: {"to": string[], "subject": string, "body": string}. "to" must only contain addresses written in the request. Write the body as the sender would — warm, clear, complete, in the language the request asks for (default: the request's language). No placeholders like [Name]; sign off without inventing a name.` },
          { role: "user", content: text },
        ], maxTokens: 700, signal: AbortSignal.timeout(25000), task: "general", tier: "ultra" })) raw += d;

        let mail: { to?: unknown; subject?: unknown; body?: unknown } = {};
        try { mail = JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] ?? "{}"); } catch { /* handled below */ }
        // Only ever send to an address the user actually typed.
        const to = (Array.isArray(mail.to) ? mail.to : [mail.to]).map((a) => String(a ?? "").trim().toLowerCase()).filter((a) => allowed.includes(a));
        const subject = keepConversationScript(String(mail.subject ?? ""), [text]).trim().slice(0, 200);
        const message = keepConversationScript(String(mail.body ?? ""), [text]).trim().slice(0, 20000);
        if (!to.length || !subject || !message) return json({ error: "I couldn't put that email together. Try saying who it's for and what it should say." }, 422);

        const { GOOGLE_TOOLS, runGoogleTool } = await import("@/lib/googleTools.server");
        const send = GOOGLE_TOOLS.find((t) => t.name === "gmail_send")!;
        try {
          await runGoogleTool(user.userId, send, { to: to.join(", "), subject, body: message });
        } catch (e) {
          const m = (e as Error).message;
          if (m === "not_connected" || m === "reconnect_required") return json({ error: "Your Gmail connection expired. Connect Gmail again.", needsGoogle: true }, 409);
          console.error("[chat-mail] send failed", m);
          return json({ error: "Gmail didn't accept the email. Try again in a moment." }, 502);
        }
        return json({ to, subject, body: message });
      },
    },
  },
});
