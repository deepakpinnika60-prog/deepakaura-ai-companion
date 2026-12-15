/**
 * Owner-controlled switches and daily limits, edited from the admin panel (Controls tab) and
 * stored in aura_settings. Client-safe: defaults and validation only; reads live in appSettings.server.ts.
 * Defaults equal the limits AURA shipped with, so a missing or broken row never changes behaviour.
 */
import { CEILINGS, FREE_LIMITS, TRIAL } from "./usageLimits";

export type Severity = "low" | "medium" | "high" | "critical";
export const SEVERITIES: Severity[] = ["low", "medium", "high", "critical"];

export type AppSettings = {
  live_enabled: boolean;
  limit_chat: number;
  limit_image: number;
  limit_file: number;
  limit_video: number;
  limit_live: number;
  limit_max: number;
  limit_meeting: number;
  limit_guest_chat: number;
  limit_tts: number;
  limit_stt: number;
  limit_assist: number;
  maintenance_message: string;
  telegram_alerts: boolean;
  alert_min_severity: Severity;
  bug_scan_enabled: boolean;
};

export const DEFAULT_SETTINGS: AppSettings = {
  live_enabled: true,
  limit_chat: FREE_LIMITS.chat,
  limit_image: FREE_LIMITS.image,
  limit_file: FREE_LIMITS.file,
  limit_video: FREE_LIMITS.video,
  limit_live: TRIAL.live,
  limit_max: TRIAL.max,
  limit_meeting: TRIAL.meeting,
  limit_guest_chat: 10,
  limit_tts: CEILINGS.tts,
  limit_stt: CEILINGS.stt,
  limit_assist: CEILINGS.assist,
  maintenance_message: "",
  telegram_alerts: true,
  alert_min_severity: "medium",
  bug_scan_enabled: true,
};

const LIMIT_MAX = 100_000;

/** Merge stored JSON over defaults, keeping only valid values (wrong types fall back to defaults). */
export function parseSettings(raw: unknown): AppSettings {
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: AppSettings = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof AppSettings)[]) {
    const v = src[key];
    const d = DEFAULT_SETTINGS[key];
    if (typeof d === "boolean" && typeof v === "boolean") (out as Record<string, unknown>)[key] = v;
    else if (typeof d === "number" && typeof v === "number" && Number.isFinite(v)) (out as Record<string, unknown>)[key] = Math.min(LIMIT_MAX, Math.max(0, Math.floor(v)));
    else if (key === "alert_min_severity" && SEVERITIES.includes(v as Severity)) out.alert_min_severity = v as Severity;
    else if (key === "maintenance_message" && typeof v === "string") out.maintenance_message = v.trim().slice(0, 300);
  }
  return out;
}

/** True when an issue of this severity is at or above the owner's alert threshold. */
export function meetsSeverity(severity: Severity, min: Severity): boolean {
  return SEVERITIES.indexOf(severity) >= SEVERITIES.indexOf(min);
}

/** Limits and notices any visitor may see (no switches that reveal internals). */
export type PublicConfig = Pick<AppSettings, "limit_chat" | "limit_image" | "limit_file" | "limit_video" | "limit_live" | "limit_max" | "limit_meeting" | "maintenance_message">;
export function publicConfig(s: AppSettings): PublicConfig {
  const { limit_chat, limit_image, limit_file, limit_video, limit_live, limit_max, limit_meeting, maintenance_message } = s;
  return { limit_chat, limit_image, limit_file, limit_video, limit_live, limit_max, limit_meeting, maintenance_message };
}
