import { createFileRoute } from "@tanstack/react-router";
import { auraRequest, humanLines } from "@/lib/meetingJoin";

// Meeting BaaS events. We trust an event only after confirming the bot belongs
// to our Meeting BaaS account (lookup with our own key), so forged posts do nothing.
export const Route = createFileRoute("/api/public/meetingbaas/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = process.env.MEETING_BAAS_API_KEY;
        if (!key) return new Response("off", { status: 503 });
        const raw = await request.text();
        if (raw.length > 100_000) return new Response("too big", { status: 413 });
        let ev: any; try { ev = JSON.parse(raw); } catch { return new Response("bad", { status: 400 }); }
        const botId = String(ev?.data?.bot_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(botId)) return new Response("ok");
        const MB = "https://api.meetingbaas.com";
        const h = { "x-meeting-baas-api-key": key, "Content-Type": "application/json" };
        const isChat = ev.event === "bot.chat_message";
        const question = isChat ? auraRequest(String(ev.data?.text ?? "").slice(0, 1000), String(ev.data?.sender_name ?? "")) : null;
        // Chat lines nobody addressed to AURA need no work at all.
        if (isChat && !question) return new Response("ok");

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const findRow = () => supabaseAdmin.from("aura_meetings").select("id, data").eq("data->>botId", botId).maybeSingle().then((r) => r.data);
        // The ownership check and the meeting lookup run together so replies start sooner.
        const [own, row] = await Promise.all([fetch(`${MB}/v2/bots/${botId}`, { headers: h }), findRow()]);
        if (!own.ok) return new Response("unknown bot", { status: 401 });

        if (!isChat) {
          // Live transcript pieces arrive during the call; append them to the meeting.
          const d = ev.data ?? {};
          const items: any[] = Array.isArray(d.utterances) ? d.utterances : Array.isArray(d.transcript) ? d.transcript : (d.text || d.words) ? [d] : [];
          const add = items.map((u) => {
            const t = String(u.text ?? (Array.isArray(u.words) ? u.words.map((w: any) => w.text ?? w.word).join(" ") : "")).trim();
            const who = u.speaker_name ?? u.speaker ?? "Speaker";
            return t ? `${typeof who === "number" ? `Speaker ${who + 1}` : who}: ${t}`.slice(0, 2000) : "";
          }).filter(Boolean);
          if (/transcri/i.test(String(ev.event)) && add.length && row) {
            const md = (row.data ?? {}) as any;
            const live = `${md.liveTranscript ?? ""}${add.join("\n")}\n`.slice(-200_000);
            await supabaseAdmin.from("aura_meetings").update({ data: { ...md, liveTranscript: live }, updated_at: new Date().toISOString() }).eq("id", row.id);
          }
          return new Response("ok");
        }

        const meeting = (row?.data ?? {}) as any;
        // The service can deliver the same chat event twice; answer each message once.
        const seenKey = `${ev.data?.sender_name ?? ""}|${ev.data?.timestamp ?? ev.data?.created_at ?? ""}|${question}`.slice(0, 300);
        if ((meeting.chatSeen ?? []).includes(seenKey)) return new Response("ok");

        const recent = humanLines(String(meeting.liveTranscript || meeting.transcript || "")).join("\n").slice(-12000);
        const { fleetStream } = await import("@/lib/auraFleet.server");
        let answer = "";
        for await (const d of fleetStream({ messages: [
          { role: "system", content: "You are AURA, an assistant inside a live meeting. Reply in 1-3 short sentences, plain text. Use the transcript when the question is about the meeting; otherwise answer from general knowledge. Reply in the asker's language." },
          { role: "user", content: `Recent transcript:\n${recent || "(nothing said yet)"}\n\n${ev.data?.sender_name ?? "Someone"} asks: ${question}` },
        ], maxTokens: 300, signal: AbortSignal.timeout(20000), task: "general", tier: "ultra" })) answer += d;
        answer = answer.trim().slice(0, 1500) || "Sorry, I couldn't answer that right now.";
        await fetch(`${MB}/v2/bots/${botId}/send-chat-message`, { method: "POST", headers: h, body: JSON.stringify({ message: `AURA: ${answer}` }) }).catch(() => {});
        if (row) {
          // Re-read first: transcript lines may have arrived while AURA was answering, and must not be overwritten.
          const fresh = await findRow();
          const cur = (fresh?.data ?? meeting) as any;
          const qa = [...(cur.qa ?? []), { q: `${ev.data?.sender_name ?? "Meet"} (in Meet): ${question}`, a: answer }];
          const chatSeen = [...(cur.chatSeen ?? []), seenKey].slice(-50);
          await supabaseAdmin.from("aura_meetings").update({ data: { ...cur, qa, chatSeen }, updated_at: new Date().toISOString() }).eq("id", row.id);
        }
        return new Response("ok");
      },
    },
  },
});
