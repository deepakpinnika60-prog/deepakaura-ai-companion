/**
 * AURA Vault bridge — pulls decrypted keys from the owner's AURA Key Vault
 * (AURA_VAULT_URL + AURA_VAULT_TOKEN) into server memory. Keys already set in
 * project secrets win; vault only fills names that are missing, so a vault
 * outage never breaks anything that works today. Refreshed every 5 minutes.
 */
const TTL_MS = 5 * 60 * 1000;
let lastLoad = 0;
/** After a failed load, wait this long before asking again so a broken vault cannot stall every request. */
const RETRY_MS = 60 * 1000;
let lastFailure = 0;
let problem: "refused" | "unreachable" | null = null;
/** Why keys could not be loaded on the last attempt: the vault refused AURA's token, or it did not answer. Null when the last load worked. */
export function vaultProblem(): "refused" | "unreachable" | null { return problem; }
const fromVault = new Set<string>();

export function applyVaultKeys(keys: Record<string, unknown>, env: Record<string, string | undefined>): string[] {
  const applied: string[] = [];
  for (const [name, value] of Object.entries(keys)) {
    if (!/^[A-Z_][A-Z0-9_]*$/.test(name) || typeof value !== "string" || !value) continue;
    if (name.startsWith("AURA_VAULT_")) continue;
    if (env[name] && !fromVault.has(name)) continue; // project secret wins
    env[name] = value;
    fromVault.add(name);
    applied.push(name);
  }
  return applied;
}

let refused = false;
async function fetchModel(base: string, model: string, tokens: string[]): Promise<Record<string, unknown> | null> {
  for (const token of tokens) {
    try {
      const res = await fetch(`${base}/api/public/vault/keys?model=${model}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) { if (res.status === 401 || res.status === 403) refused = true; await res.body?.cancel().catch(() => {}); continue; }
      const data = (await res.json()) as { keys?: Record<string, unknown> };
      if (data.keys && typeof data.keys === "object") return data.keys;
    } catch (e) {
      console.warn("[vault] unreachable", (e as Error).message);
    }
  }
  return null;
}

async function load(): Promise<void> {
  const base = process.env["AURA_VAULT_URL"]?.replace(/\/+$/, "");
  const tokens = [process.env["AURA_VAULT_TOKEN_LITE"], process.env["AURA_VAULT_TOKEN"]].filter((t): t is string => !!t);
  if (!base || !tokens.length || !base.startsWith("https://")) return;
  refused = false;
  const [ultra, lite] = await Promise.all([fetchModel(base, "ultra", tokens), fetchModel(base, "lite", tokens)]);
  if (!ultra && !lite) {
    problem = refused ? "refused" : "unreachable";
    lastFailure = Date.now();
    console.warn(`[vault] fetch failed (${problem})`);
    return;
  }
  applyVaultKeys({ ...(lite ?? {}), ...(ultra ?? {}) }, process.env);
  problem = null;
  lastLoad = Date.now();
}

/**
 * Make sure vault keys are in memory. Cheap when cached; never throws.
 * Each request runs its own load — Cloudflare Workers reject awaiting a promise
 * created by another request, so a shared in-flight promise crashed page loads.
 */
export async function ensureVaultKeys(): Promise<void> {
  if (Date.now() - lastLoad < TTL_MS || Date.now() - lastFailure < RETRY_MS) return;
  try {
    await load();
  } catch (e) {
    console.warn("[vault] load failed", (e as Error).message);
  }
}
