/**
 * The machines behind Cloud mode. A provider is anything that can rent out an isolated computer:
 * the task engine only ever talks to this interface, so another provider can be added here without
 * touching planning, the agents or the page. Keys are read on the server, inside a request, and are
 * only ever sent to the provider's own address.
 */
import { hasCloudBrowser } from "@/lib/cloudBrowser.server";
import type { CloudCapability, CloudProviderInfo } from "./skyCloudMode";

/** A running machine: its id, how to reach a port on it, and the headers that port expects. */
export type CloudBox = { id: string; host: (port: number) => string; headers: Record<string, string> };
export type CloudHealth = { ok: boolean; detail: string };
export interface CloudComputerProvider {
  readonly id: string;
  readonly label: string;
  readonly gives: readonly CloudCapability[];
  /** Its key is set on the server. */
  configured(): boolean;
  /** Asks the provider itself whether the key works. */
  health(signal?: AbortSignal): Promise<CloudHealth>;
  /** Starts a fresh, empty machine that ends by itself after `timeoutSecs`. */
  create(o: { timeoutSecs: number; template?: string }): Promise<CloudBox>;
  status(id: string): Promise<"running" | "gone" | "unknown">;
  /** Ends the machine and everything on it. Safe to call twice. */
  destroy(id: string): Promise<void>;
  /** A screen a person can watch, for providers that have one. None of the connected ones do. */
  desktop?(box: CloudBox): Promise<{ url: string }>;
}

const E2B_API = "https://api.e2b.app";
const e2bKey = () => process.env["E2B_API_KEY"]?.trim() ?? "";

export const e2bProvider: CloudComputerProvider = {
  id: "e2b", label: "E2B cloud computer", gives: ["code", "files"],
  configured: () => !!e2bKey(),
  async health(signal) {
    const key = e2bKey();
    if (!key) return { ok: false, detail: "No key is set." };
    try {
      const r = await fetch(`${E2B_API}/sandboxes`, { headers: { "X-API-KEY": key }, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(6000)]) : AbortSignal.timeout(6000) });
      if (r.ok) return { ok: true, detail: "The key works." };
      return { ok: false, detail: r.status === 401 || r.status === 403 ? "The key was refused." : `It answered with an error (${r.status}).` };
    } catch { return { ok: false, detail: "It did not answer in time." }; }
  },
  async create({ timeoutSecs, template = "code-interpreter-v1" }) {
    const key = e2bKey();
    if (!key) throw new Error("MAX's computer isn't set up yet.");
    const r = await fetch(`${E2B_API}/sandboxes`, {
      method: "POST", headers: { "X-API-KEY": key, "Content-Type": "application/json" },
      body: JSON.stringify({ templateID: template, timeout: Math.min(3600, Math.max(30, Math.round(timeoutSecs))) }),
    });
    if (!r.ok) throw new Error(`Cloud computer didn't start [${r.status}]: ${(await r.text()).slice(0, 160)}`);
    const j = (await r.json()) as { sandboxID?: string; envdAccessToken?: string; trafficAccessToken?: string };
    const id = String(j.sandboxID ?? "");
    // The id becomes part of a web address: anything but plain letters and digits is refused.
    if (!/^[a-z0-9]{6,64}$/.test(id)) throw new Error("Cloud computer returned an unexpected id.");
    const headers: Record<string, string> = {};
    if (j.envdAccessToken) headers["X-Access-Token"] = j.envdAccessToken;
    if (j.trafficAccessToken) headers["E2B-Traffic-Access-Token"] = j.trafficAccessToken;
    return { id, host: (port) => `https://${port}-${id}.e2b.app`, headers };
  },
  async status(id) {
    const key = e2bKey();
    if (!key || !/^[a-z0-9]{6,64}$/.test(id)) return "unknown";
    const r = await fetch(`${E2B_API}/sandboxes/${id}`, { headers: { "X-API-KEY": key }, signal: AbortSignal.timeout(6000) }).catch(() => null);
    return !r ? "unknown" : r.ok ? "running" : r.status === 404 ? "gone" : "unknown";
  },
  async destroy(id) {
    const key = e2bKey();
    if (key && /^[a-z0-9]{6,64}$/.test(id)) await fetch(`${E2B_API}/sandboxes/${id}`, { method: "DELETE", headers: { "X-API-KEY": key } }).catch(() => undefined);
  },
};

/** Every cloud computer provider this app knows. A new one is added to this list and nowhere else. */
export const COMPUTER_PROVIDERS: readonly CloudComputerProvider[] = [e2bProvider];

/** The provider cloud tasks run on: the one named in SKY_CLOUD_PROVIDER, else the first that is set up. Null when none is. */
export function computerProvider(): CloudComputerProvider | null {
  const named = process.env["SKY_CLOUD_PROVIDER"]?.trim().toLowerCase();
  const usable = COMPUTER_PROVIDERS.filter((p) => p.configured());
  return (named ? usable.find((p) => p.id === named) : usable[0]) ?? null;
}

/** Everything Cloud mode stands on, as it is right now. Only the cloud computer is asked live; the rest report whether they are set up. */
export async function cloudProviders(signal?: AbortSignal): Promise<CloudProviderInfo[]> {
  const env = (k: string) => !!process.env[k]?.trim();
  const mind = env("GEMINI_API_KEY") || env("GROQ_API_KEY");
  const computers = await Promise.all(COMPUTER_PROVIDERS.map(async (p): Promise<CloudProviderInfo> => {
    const configured = p.configured();
    const health = configured ? await p.health(signal) : null;
    return { id: p.id, label: p.label, role: "computer", configured, healthy: health ? health.ok : null, detail: health ? health.detail : "No key is set.", gives: [...p.gives] };
  }));
  return [
    { id: "mind", label: "AURA Ultra's models", role: "mind", configured: mind, healthy: null, detail: mind ? "Keys are set; they are tried when a task runs." : "No model key is set.", gives: ["think"] },
    { id: "search", label: env("TAVILY_API_KEY") ? "Tavily web search" : "Keyless web search", role: "search", configured: true, healthy: null, detail: env("TAVILY_API_KEY") ? "Key is set; free search engines are the backup." : "Free search engines only; results are thinner without a Tavily key.", gives: ["research"] },
    ...computers,
    { id: "browserless", label: "Browserless cloud browser", role: "browser", configured: hasCloudBrowser(), healthy: null, detail: hasCloudBrowser() ? "Key is set. Used by Web Operator, where you watch and approve; background tasks only read pages." : "No key is set.", gives: ["browser"] },
    // The schedule is part of this app's backend: it wakes waiting tasks every three minutes whether or not anyone is signed in.
    { id: "scheduler", label: env("INNGEST_EVENT_KEY") ? "Inngest and the 3-minute schedule" : "The 3-minute schedule", role: "scheduler", configured: true, healthy: null, detail: env("INNGEST_EVENT_KEY") ? "Tasks start at once and are also picked up by the schedule." : "A waiting task is picked up within about three minutes.", gives: ["background"] },
  ];
}
