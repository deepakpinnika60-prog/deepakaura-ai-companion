/**
 * Where Sky Cloud works. Local mode is the user's own computer through the AURA desktop app. Cloud
 * mode is work done on rented machines, with the user's computer switched off. The two never stand in
 * for each other: when the chosen one is not ready the user is told, and nothing runs somewhere else.
 * This file is the contract the page and the server share. Pure: no network, no secrets.
 */
import { isActive, isPaused, ROLE_LABEL, type MaxRole, type MaxStep } from "../maxCore";

export type SkyMode = "local" | "cloud";
export const skyMode = (v: unknown): SkyMode => (v === "cloud" ? "cloud" : "local");

export const CLOUD_CAPABILITIES = ["think", "research", "code", "files", "background", "browser", "desktop"] as const;
export type CloudCapability = (typeof CLOUD_CAPABILITIES)[number];
export const CAPABILITY_LABEL: Record<CloudCapability, string> = {
  think: "Plan, write and review", research: "Search and read the web", code: "Write and run code", files: "Make files and charts",
  background: "Keep working with your computer off", browser: "Click and type on websites (in Web Operator, while you watch)", desktop: "A full cloud desktop you can watch",
};

/** What stands behind a capability: a rented machine, a browser service, a search service, the model keys, the scheduler. */
export type CloudProviderRole = "computer" | "browser" | "search" | "mind" | "scheduler";
/** `healthy` is null when the provider was not asked (no cheap way to ask, or it is not set up). */
export type CloudProviderInfo = { id: string; label: string; role: CloudProviderRole; configured: boolean; healthy: boolean | null; detail: string; gives: CloudCapability[] };
export type CloudCapabilityState = { ready: boolean; why: string };
export type CloudStatus = {
  providers: CloudProviderInfo[];
  capabilities: Record<CloudCapability, CloudCapabilityState>;
  /** A task can be started and will do real work in the cloud. */
  ready: boolean;
  /** One line for the user: what Cloud mode can do right now, or what is missing. */
  line: string;
};

const NEEDS: Record<CloudCapability, string> = {
  think: "The AI model keys are not set up on the server.",
  research: "No web search is available.",
  code: "No cloud computer is connected. Add an E2B key in the server's settings to run code and make files.",
  files: "No cloud computer is connected. Add an E2B key in the server's settings to run code and make files.",
  background: "No scheduler is set up, so a task only moves while this page is open.",
  browser: "No cloud browser is connected. Add a Browserless key in the server's settings.",
  desktop: "Not available: none of the connected providers offers a remote desktop. It needs a provider that does.",
};

/**
 * What Cloud mode can really do, from the providers as they stand. A capability is ready only when a
 * provider that gives it is set up and did not fail its health check; nothing is assumed.
 */
export function cloudStatus(providers: CloudProviderInfo[]): CloudStatus {
  const capabilities = {} as Record<CloudCapability, CloudCapabilityState>;
  for (const cap of CLOUD_CAPABILITIES) {
    const givers = providers.filter((p) => p.gives.includes(cap));
    const up = givers.find((p) => p.configured && p.healthy !== false);
    const down = givers.find((p) => p.configured && p.healthy === false);
    capabilities[cap] = up ? { ready: true, why: up.label } : { ready: false, why: down ? `${down.label} is not answering: ${down.detail}` : NEEDS[cap] };
  }
  const ready = capabilities.think.ready && (capabilities.research.ready || capabilities.code.ready);
  // What a cloud task does by itself. The cloud browser is listed apart: it is driven from Web Operator with the user watching.
  const can = CLOUD_CAPABILITIES.filter((c) => capabilities[c].ready && c !== "think" && c !== "background" && c !== "browser").map((c) => CAPABILITY_LABEL[c].toLowerCase());
  const line = !capabilities.think.ready ? `Cloud mode is not set up yet. ${NEEDS.think}`
    : !ready ? "Cloud mode is not set up yet: there is nothing for it to work with."
    : `Cloud mode can ${can.join(", ") || "plan and write"}${capabilities.background.ready ? ", and keeps going with your computer off" : ", while this page is open"}.`;
  return { providers, capabilities, ready, line };
}

export type SkyModeState = { mode: SkyMode; ready: boolean; why: string };
/**
 * The mode the user chose, and whether it can be used. It never answers with the other mode: a cloud
 * task does not quietly run on the user's computer, nor a local one in the cloud.
 */
export function resolveMode(wanted: SkyMode, o: { local: { ready: boolean; why: string }; cloud: { ready: boolean; why: string } }): SkyModeState {
  const side = wanted === "cloud" ? o.cloud : o.local;
  return { mode: wanted, ready: side.ready, why: side.ready ? "" : side.why };
}

/** A cloud task as the Sky Cloud page shows it, read from the task engine's own row. */
export type CloudTaskState = "waiting" | "running" | "paused" | "done" | "failed" | "cancelled";
export type CloudTaskView = {
  id: string; goal: string; state: CloudTaskState;
  /** Who is working now, in a word; empty when nobody is. */
  agent: string;
  /** What that agent is doing. */
  doing: string;
  done: number; total: number;
  /** The reviewer finished its check of the result. */
  reviewed: boolean;
  error: string;
  createdAt: string;
};
type MaxRow = { id: string; goal: string; status: string; plan: unknown; error?: string | null; lease_until?: string | null; created_at: string };

export function cloudTaskView(t: MaxRow, now = Date.now()): CloudTaskView {
  const plan = (Array.isArray(t.plan) ? t.plan : []) as MaxStep[];
  const next = plan.find((s) => s.status === "pending");
  const state: CloudTaskState = t.status === "done" ? "done" : t.status === "failed" ? "failed" : t.status === "cancelled" ? "cancelled"
    : isPaused(t, now) ? "paused" : t.status === "running" ? "running" : "waiting";
  const role = next?.role as MaxRole | undefined;
  return {
    id: t.id, goal: t.goal.replace(/^\s*(\[[^\]]{1,40}\]\s*)+/, "").trim().slice(0, 300) || t.goal.slice(0, 300), state,
    agent: isActive(t.status) ? (role ? ROLE_LABEL[role] : "Lead") : "", doing: isActive(t.status) ? (next?.title ?? "Planning the work") : "",
    done: plan.filter((s) => s.status !== "pending").length, total: plan.length,
    reviewed: plan.some((s) => s.role === "reviewer" && s.status === "done"),
    error: (t.error ?? "").slice(0, 300), createdAt: t.created_at,
  };
}
