import { keepConversationScript } from "@/lib/scriptDrift";
import { createFileRoute } from "@tanstack/react-router";
import { getRequestUser, signInRequired } from "@/lib/requestAuth.server";
import { readJson, BODY_LIMITS } from "@/lib/requestGuard.server";

const json = (d: unknown, status = 200) => Response.json(d, { status });

async function ask(system: string, user: string, tier: "lite" | "ultra") {
  const { fleetStream } = await import("@/lib/auraFleet.server");
  let out = "";
  for await (const d of fleetStream({ messages: [{ role: "system", content: system }, { role: "user", content: user }], maxTokens: 1800, signal: AbortSignal.timeout(60000), task: "document", tier })) out += d;
  return out;
}

// Meeting BaaS transcript files vary by provider; accept the common shapes.
function parseTranscript(t: any): string {
  const arr: any[] = Array.isArray(t) ? t : t?.utterances ?? t?.result?.utterances ?? t?.transcription?.utterances ?? t?.segments ?? t?.data ?? [];
  if (!Array.isArray(arr)) return typeof t === "string" ? t : "";
  return arr.map((u) => {
    const who = u.speaker_name ?? u.speaker ?? u.name ?? "Speaker";
    const text = u.text ?? (Array.isArray(u.words) ? u.words.map((w: any) => w.text ?? w.word).join(" ") : "");
    return text ? `${typeof who === "number" ? `Speaker ${who + 1}` : who}: ${String(text).trim()}` : "";
  }).filter(Boolean).join("\n");
}

export const Route = createFileRoute("/api/meetings")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await getRequestUser(request);
        if (!user) return signInRequired();
        const { isAdminRequest } = await import("@/lib/requestGuard.server");
        // Plan check and body read run together so pressing Join starts the bot sooner.
        const [admin, sub, body] = await Promise.all([
          isAdminRequest(request),
          user.sb.from("aura_subscriptions").select("id").eq("status", "active").in("plan", ["ultra", "flash"])
            .gt("current_period_end", new Date().toISOString()).limit(1).maybeSingle().then((r) => r.data),
          readJson(request, BODY_LIMITS.media),
        ]);
        const b = body as { action?: string; url?: string; botId?: string; transcript?: string; question?: string; title?: string };
        // Free users get a daily number of meetings; only sending the bot is counted.
        const trialUser = !admin && !sub;
        const key = process.env.MEETING_BAAS_API_KEY;
        const MB = "https://api.meetingbaas.com";
        const mbH = () => ({ "x-meeting-baas-api-key": key!, "Content-Type": "application/json" });
        const okId = (v: unknown) => /^[\w-]{8,64}$/.test(String(v));

        if (b.action === "join") {
          const url = String(b.url ?? "").trim();
          if (!/^https:\/\/(meet\.google\.com\/[a-z0-9-]+|([\w-]+\.)?zoom\.us\/(j|my|w)\/|teams\.(microsoft|live)\.com\/)/i.test(url)) return json({ error: "Paste a Google Meet, Zoom or Microsoft Teams link." }, 400);
          if (!key) return json({ error: "Meeting bot isn't switched on yet. Use \"Record in room\" for now.", needsBot: true }, 503);
          if (trialUser) {
            // Counted only for a valid link, so a typo never uses up the day's free meeting.
            const { consumeTrial } = await import("@/lib/usage.server");
            const t = await consumeTrial(user.userId, "meeting");
            if (!t.ok) return json({ error: t.error }, t.status);
          }
          const r = await fetch(`${MB}/v2/bots`, { method: "POST", headers: mbH(),
            body: JSON.stringify({ meeting_url: url, bot_name: "AURA Notetaker", recording_mode: "audio_only",
              entry_message: "Hi, I'm AURA. I'm taking notes for this meeting.", transcription_enabled: true, transcription_config: { provider: "gladia" },
              callback_enabled: true, callback_config: { url: `${new URL(request.url).origin}/api/public/meetingbaas/webhook`, method: "POST" } }) });
          const d = await r.json().catch(() => ({})) as { data?: { bot_id?: string }; message?: string };
          if (r.status === 402) return json({ error: "Meeting bot account is out of tokens. Top up Meeting BaaS." }, 402);
          if (!r.ok || !d.data?.bot_id) return json({ error: "AURA couldn't join that meeting. Check the link and try again." }, 502);
          return json({ botId: d.data.bot_id });
        }

        if (b.action === "status") {
          if (!key || !okId(b.botId)) return json({ error: "Unknown meeting bot" }, 400);
          const r = await fetch(`${MB}/v2/bots/${encodeURIComponent(String(b.botId))}`, { headers: mbH() });
          const d = await r.json().catch(() => ({})) as { data?: { status?: string; transcription?: string | null; error_message?: string | null } };
          const status = d.data?.status ?? "joining_call";
          let transcript = "";
          const tu = d.data?.transcription;
          if (tu && /^https:\/\//.test(tu)) {
            const t = await fetch(tu).then((x) => x.json()).catch(() => null);
            transcript = parseTranscript(t);
          }
          const { data: row } = await user.sb.from("aura_meetings").select("data").eq("data->>botId", String(b.botId)).maybeSingle();
          if (!transcript) transcript = String((row?.data as any)?.liveTranscript ?? "");
          return json({ status, transcript, qa: (row?.data as any)?.qa ?? [], error: d.data?.error_message ?? null });
        }

        if (b.action === "leave") {
          if (key && okId(b.botId)) await fetch(`${MB}/v2/bots/${encodeURIComponent(String(b.botId))}/leave`, { method: "POST", headers: mbH(), body: "{}" }).catch(() => {});
          return json({ ok: true });
        }

        if (b.action === "chat") {
          const msg = String((b as any).message ?? "").trim().slice(0, 2000);
          if (!key || !okId(b.botId) || !msg) return json({ error: "Nothing to send" }, 400);
          const r = await fetch(`${MB}/v2/bots/${encodeURIComponent(String(b.botId))}/send-chat-message`, { method: "POST", headers: mbH(), body: JSON.stringify({ message: msg }) });
          if (r.status === 422) return json({ error: "Chat is turned off in this meeting." }, 422);
          if (r.status === 409) return json({ error: "AURA isn't in the call right now." }, 409);
          if (!r.ok) return json({ error: "Couldn't post in Meet chat." }, 502);
          return json({ ok: true });
        }

        if (b.action === "upcoming" || b.action === "draft") {
          const { runGoogleTool } = await import("@/lib/googleTools.server");
          const app = b.action === "upcoming" ? "google_calendar" : "google_mail";
          const tool = b.action === "upcoming"
            ? { app, name: "meet_upcoming", title: "", description: "", readOnly: true, inputSchema: { type: "object" as const, properties: {} },
                run: async (call: (p: string) => Promise<any>) => {
                  const now = new Date(); const end = new Date(now.getTime() + 7 * 864e5);
                  const r = await call(`/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=20&timeMin=${now.toISOString()}&timeMax=${end.toISOString()}`);
                  return JSON.stringify((r.items ?? []).map((e: any) => ({ title: e.summary ?? "(no title)", start: e.start?.dateTime ?? e.start?.date, link: e.hangoutLink ?? (String(e.location ?? "").match(/https:\/\/meet\.google\.com\/[\w-]+/)?.[0] ?? null), people: (e.attendees ?? []).length })).filter((e: any) => e.link));
                } }
            : (await import("@/lib/googleTools.server")).GOOGLE_TOOLS.find((t) => t.name === "gmail_draft")!;
          try {
            const out = await runGoogleTool(user.userId, tool as any, { to: String((b as any).to ?? ""), subject: String(b.title ?? "Meeting notes").slice(0, 200), body: String((b as any).body ?? "").slice(0, 20000) });
            return json(b.action === "upcoming" ? { events: JSON.parse(out) } : { ok: true, message: out });
          } catch (e) {
            const m = (e as Error).message;
            if (m === "not_connected" || m === "reconnect_required") return json({ error: "Connect Google first", needsGoogle: app }, 409);
            return json({ error: "Google didn't respond. Try again." }, 502);
          }
        }

        const transcript = String(b.transcript ?? "").slice(-60000);
        if (b.action === "ask") {
          const q = String(b.question ?? "").slice(0, 1000);
          if (!q.trim()) return json({ error: "Ask a question" }, 400);
          const { data: past } = await user.sb.from("aura_meetings").select("data").order("updated_at", { ascending: false }).limit(6);
          const memory = (past ?? []).map((r: any) => r.data).filter((d: any) => d?.notes?.summary && d.transcript !== transcript).slice(0, 5)
            .map((d: any) => `- ${d.title}: ${String(d.notes.summary).slice(0, 400)}${d.notes.actions?.length ? ` Actions: ${d.notes.actions.map((a: any) => `${a.task} (${a.owner})`).join("; ").slice(0, 300)}` : ""}`).join("\n");
          const answer = await ask("You are AURA, a meeting assistant listening to a live meeting. Answer briefly (max 4 sentences) using the transcript; if it isn't in the transcript, say so and answer from general knowledge, clearly marked. Reply in the user's language.", `${memory ? `Earlier meetings (use when relevant, say which meeting):\n${memory}\n\n` : ""}Transcript so far:\n${transcript || "(nothing yet)"}\n\nQuestion: ${q}`, "ultra");
          return json({ answer: keepConversationScript(answer, [q], [transcript, memory]).trim() });
        }

        if (b.action === "summarize") {
          const { hasRealDiscussion, humanLines, EMPTY_NOTES_SUMMARY } = await import("@/lib/meetingJoin");
          // Silence, noise or only AURA's greeting: say so plainly instead of letting the model invent notes.
          if (!hasRealDiscussion(transcript)) return json({ title: b.title || "Meeting", summary: EMPTY_NOTES_SUMMARY, keyPoints: [], topics: [], decisions: [], actions: [] });
          const spoken = humanLines(transcript).join("\n");
          const raw = await ask(`You write meeting notes from a transcript. Use ONLY facts people actually said — never invent topics, names, numbers, owners, dates or decisions, and never fill gaps with likely content. Return strict JSON: {"title": string, "summary": string (1-5 sentences, shorter when little was said), "keyPoints": string[], "topics": [{"title": string, "points": string[]}], "decisions": string[], "actions": [{"task": string, "owner": string, "due": string}]}. Empty arrays are correct when nothing fits. Only list a decision or action if someone clearly stated it. Use "Unassigned" when no owner is said and "" when no deadline is said. Same language as the transcript.`, `Meeting: ${b.title ?? ""}\n\n${spoken}`, "ultra");
          const notesText = keepConversationScript(raw, [], [transcript]);
          const m = notesText.match(/\{[\s\S]*\}/);
          try { return json(JSON.parse(m ? m[0] : notesText)); } catch { return json({ title: b.title || "Meeting", summary: notesText.trim(), keyPoints: [], decisions: [], actions: [] }); }
        }
        // Finished notes go only to the signed-in user's own address, never a typed recipient.
        if (b.action === "emailme") {
          if (!user.email) return json({ error: "No email on your account" }, 400);
          const { sendMaxMail } = await import("@/lib/maxMail.server");
          const r = await sendMaxMail({ userId: user.userId, replyTo: user.email, taskId: `meeting-${String((b as any).id ?? "").slice(0, 40)}`, to: user.email, subject: `Meeting notes: ${String(b.title ?? "Meeting").slice(0, 150)}`, body: String((b as any).body ?? "").slice(0, 20000) });
          return r.ok ? json({ ok: true }) : json({ error: r.error }, r.status);
        }
        return json({ error: "Unknown action" }, 400);
      },
    },
  },
});
