import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { isRunnableApp } from "./auraApps";
const id = z.string().uuid();
const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list") }),
  z.object({ action: z.literal("get"), id }),
  z.object({ action: z.literal("versions"), id }),
  z.object({ action: z.literal("delete"), id }),
  z.object({
    action: z.literal("save"),
    id: id.optional(),
    title: z.string().trim().min(1).max(200),
    content: z.string().min(1).max(180000),
  }),
]);
/** Reuse private canvases and their revision trigger: no duplicate app database. */
export const auraAppsAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: z.infer<typeof Input>) => Input.parse(value))
  .handler(async ({ data, context: { supabase: sb, userId } }) => {
    if (data.action === "list") {
      const result = await sb
        .from("aura_canvases")
        .select("*")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false });
      if (result.error) throw new Error("Your apps could not be loaded.");
      return { apps: (result.data ?? []).filter((app) => isRunnableApp(app.content)) };
    }
    if (data.action === "get" || data.action === "versions" || data.action === "delete") {
      const result = await sb
        .from("aura_canvases")
        .select("*")
        .eq("id", data.id)
        .eq("user_id", userId)
        .maybeSingle();
      if (result.error || !result.data || !isRunnableApp(result.data.content))
        throw new Error("App not found or not available to this account.");
      if (data.action === "get") return { app: result.data };
      if (data.action === "versions") {
        const versions = await sb
          .from("aura_canvas_versions")
          .select("id,title,content,created_at")
          .eq("canvas_id", data.id)
          .eq("user_id", userId)
          .order("created_at", { ascending: false });
        if (versions.error) throw new Error("Version history could not be loaded.");
        return { versions: versions.data ?? [] };
      }
      const deleted = await sb
        .from("aura_canvases")
        .delete()
        .eq("id", data.id)
        .eq("user_id", userId);
      if (deleted.error) throw new Error("App could not be deleted.");
      return { ok: true };
    }
    if (!isRunnableApp(data.content))
      throw new Error("Only complete HTML or SVG apps can be saved here.");
    const values = {
      user_id: userId,
      title: data.title,
      content: data.content,
      updated_at: new Date().toISOString(),
    };
    const result = data.id
      ? await sb
          .from("aura_canvases")
          .update(values)
          .eq("id", data.id)
          .eq("user_id", userId)
          .select()
          .single()
      : await sb.from("aura_canvases").insert(values).select().single();
    if (result.error) throw new Error("App could not be saved. Please try again.");
    return { app: result.data };
  });

const Report = z.object({
  kind: z.enum(["new", "update"]),
  outcome: z.enum(["ok", "issues", "failed", "stopped"]),
  durationMs: z.number().int().min(0).max(3_600_000),
  repaired: z.boolean(),
  issues: z.number().int().min(0).max(1000),
  promptChars: z.number().int().min(0).max(1_000_000),
  appChars: z.number().int().min(0).max(1_000_000),
  error: z.string().max(300).optional(),
});
/** Build history for the owner's admin panel: result, time and sizes only, never the request or the app. */
export const reportAppBuild = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: z.infer<typeof Report>) => Report.parse(value))
  .handler(async ({ data, context: { userId } }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("aura_app_builds").insert({
      user_id: userId, kind: data.kind, outcome: data.outcome, duration_ms: data.durationMs, repaired: data.repaired,
      issues: data.issues, prompt_chars: data.promptChars, app_chars: data.appChars, error: data.error ?? null,
    });
    if (error) console.warn("[app-build] history not saved");
    return { ok: !error };
  });
