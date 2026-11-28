import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type SharedMax = { goal: string; result: string; created_at: string; charts: { name: string; url: string }[] };

/** Public read of one finished MAX result by its share code — only the goal, report and charts, never anything else. */
export const getSharedMax = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ shareId: z.string().uuid() }).parse(d))
  .handler(async ({ data }): Promise<SharedMax | null> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: t } = await supabaseAdmin.from("max_tasks").select("goal,result,created_at,artifacts,status")
      .eq("share_id", data.shareId).eq("status", "done").maybeSingle();
    if (!t?.result) return null;
    const imgs = ((t.artifacts ?? []) as { name: string; path: string; mime: string }[]).filter((a) => a.mime?.startsWith("image/")).slice(0, 8);
    let charts: SharedMax["charts"] = [];
    if (imgs.length) {
      const { data: signed } = await supabaseAdmin.storage.from("max-artifacts").createSignedUrls(imgs.map((a) => a.path), 6 * 3600);
      charts = (signed ?? []).map((s, k) => ({ name: imgs[k].name, url: s.signedUrl ?? "" })).filter((c) => c.url);
    }
    // The approval queue can hold private email addresses and drafts — it never goes on a public link.
    const { employeeLabel, splitHandoffs } = await import("@/lib/maxEmployees");
    return { goal: employeeLabel(t.goal), result: splitHandoffs(t.result).report, created_at: t.created_at, charts };
  });
