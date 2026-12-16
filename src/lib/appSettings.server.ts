import { parseSettings, type AppSettings } from "./appSettings";

// Values only (never a shared promise: Workers reject awaiting another request's promise).
let cached: { at: number; value: AppSettings } | null = null;
const TTL_MS = 20_000;

/** Current owner settings. Never throws: a read failure keeps the last good value or the defaults. */
export async function getAppSettings(): Promise<AppSettings> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("aura_settings").select("data").eq("id", 1).maybeSingle();
    if (error) throw error;
    cached = { at: Date.now(), value: parseSettings(data?.data) };
  } catch (e) {
    console.warn("[settings] read failed", e instanceof Error ? e.message : "unknown");
    return cached?.value ?? parseSettings(null);
  }
  return cached.value;
}

export async function saveAppSettings(next: unknown, by: string): Promise<AppSettings> {
  const value = parseSettings(next);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("aura_settings").upsert({ id: 1, data: value, updated_at: new Date().toISOString(), updated_by: by });
  if (error) throw new Error("Couldn't save settings");
  cached = { at: Date.now(), value };
  return value;
}

const PAUSED: Record<"app_builder_enabled" | "max_enabled" | "operator_enabled" | "images_enabled" | "videos_enabled", string> = {
  app_builder_enabled: "The app builder is paused by the owner right now. Please try again later.",
  max_enabled: "MAX is paused by the owner right now. Please try again later.",
  operator_enabled: "The Web Operator is paused by the owner right now. Please try again later.",
  images_enabled: "Picture creation is paused by the owner right now. Please try again later.",
  videos_enabled: "Video creation is paused by the owner right now. Please try again later.",
};
/** The notice to show when the owner switched a feature off in the admin panel, otherwise null. */
export async function featurePaused(key: keyof typeof PAUSED): Promise<string | null> {
  return (await getAppSettings())[key] ? null : PAUSED[key];
}
