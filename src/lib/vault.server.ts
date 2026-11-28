/**
 * AURA Vault bridge — pulls decrypted keys from the owner's AURA Key Vault
 * (AURA_VAULT_URL + AURA_VAULT_TOKEN) into server memory. Keys already set in
 * project secrets win; vault only fills names that are missing, so a vault
 * outage never breaks anything that works today. Refreshed every 5 minutes.
 */
const TTL_MS = 5 * 60 * 1000;
let lastLoad = 0;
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

async function fetchModel(base: string, model: string, tokens: string[]): Promise<Record<string, unknown> | null> {
  for (const token of tokens) {
    try {
      const res = await fetch(`${base}/api/public/vault/keys?model=${model}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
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
  const [ultra, lite] = await Promise.all([fetchModel(base, "ultra", tokens), fetchModel(base, "lite", tokens)]);
  if (!ultra && !lite) { console.warn("[vault] fetch failed"); return; }
  applyVaultKeys({ ...(lite ?? {}), ...(ultra ?? {}) }, process.env);
  lastLoad = Date.now();
}

/**
 * Make sure vault keys are in memory. Cheap when cached; never throws.
 * Each request runs its own load — Cloudflare Workers reject awaiting a promise
 * created by another request, so a shared in-flight promise crashed page loads.
 */
export async function ensureVaultKeys(): Promise<void> {
  if (Date.now() - lastLoad < TTL_MS) return;
  try {
    await load();
  } catch (e) {
    console.warn("[vault] load failed", (e as Error).message);
  }
}
