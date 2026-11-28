import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { normalizeCondition, parsePrice, watchTriggered } from "@/lib/operatorCore";

const EXTRACT = `Read the PAGE text and report the requested item. Return ONLY JSON {"value":"short exact value as shown, e.g. ₹69,999 or 'Sold out'","number":69999 or null,"available":true|false|null}. Never invent; use {"value":"","number":null,"available":null} if not on the page.`;

/** Hourly: re-reads every active watch and flags alerts the app shows on next open. */
export const Route = createFileRoute("/api/public/cron/operator-watches")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { readPage } = await import("@/lib/cloudBrowser.server");
        const { routeChatCompletion } = await import("@/lib/omniroute/router.server");
        const due = new Date(Date.now() - 50 * 60_000).toISOString();
        const { data: rows } = await supabaseAdmin
          .from("operator_watches")
          .select("id,url,what,condition,target,last_value,last_number")
          .eq("active", true)
          .or(`last_checked.is.null,last_checked.lt.${due}`)
          .order("last_checked", { ascending: true, nullsFirst: true })
          .limit(20);
        let checked = 0, alerts = 0;
        await Promise.all((rows ?? []).map(async (w) => {
          const patch: { last_checked: string; alert?: string; alert_at?: string; seen?: boolean; last_value?: string; last_number?: number | null } = { last_checked: new Date().toISOString() };
          try {
            const page = await readPage(w.url, 9000);
            const r = await routeChatCompletion({
              tier: "utility", routeKey: "operator-watch", timeoutMs: 20_000,
              messages: [{ role: "system", content: EXTRACT }, { role: "user", content: `WANT: ${w.what}\nPAGE (${page.url}): ${page.title}\n${page.text.slice(0, 5000)}` }],
            });
            const j = JSON.parse(r.content.match(/\{[\s\S]*\}/)?.[0] ?? "{}") as { value?: string; number?: number | null; available?: boolean | null };
            const value = String(j.value ?? "").slice(0, 120);
            const num = parsePrice(j.number ?? value);
            const cond = normalizeCondition(w.condition);
            const nowValue = cond === "available" ? (j.available ? "available" : "unavailable") : value;
            if (value || cond === "available") {
              if (watchTriggered(cond, w.target === null ? null : Number(w.target), { value: w.last_value, number: w.last_number === null ? null : Number(w.last_number) }, { value: nowValue, number: num, available: j.available === true })) {
                patch.alert = cond === "available" ? `${w.what}: now available (${value || "in stock"})`
                  : cond === "change" ? `${w.what}: changed from ${w.last_value} to ${value}`
                  : `${w.what}: now ${value}${w.target !== null ? ` (your target ${w.target})` : ""}`;
                patch.alert_at = new Date().toISOString();
                patch.seen = false;
                alerts++;
              }
              patch.last_value = nowValue;
              patch.last_number = num;
            }
            checked++;
          } catch { /* page down — try next hour */ }
          await supabaseAdmin.from("operator_watches").update(patch).eq("id", w.id);
        }));
        return Response.json({ checked, alerts });
      },
    },
  },
});
