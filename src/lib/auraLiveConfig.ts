/** Defensive parsing for all user-controlled call context, including malformed JSON. */
export function parseLiveConfig(value: unknown) {
  const obj = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const text = (v: unknown, max: number) => typeof v === "string" ? v.slice(0, max) : "";
  const memories = Array.isArray(obj['memories']) ? obj['memories'].filter((v): v is string => typeof v === "string").slice(-30).map(v => v.slice(0, 300)) : [];
  const history: { role: "user" | "assistant"; content: string }[] = [];
  if (Array.isArray(obj['history'])) {
    for (const entry of obj['history'].slice(-8)) {
      if (!entry || typeof entry !== "object") continue;
      const row = entry as Record<string, unknown>;
      if ((row['role'] === "user" || row['role'] === "assistant") && typeof row['content'] === "string") history.push({ role: row['role'], content: text(row['content'], 600) });
    }
  }
  const handle = text(obj['handle'], 200);
  const sessionTicket = text(obj['sessionTicket'], 2001);
  const surface = obj['surface'] === "skycloud" ? "skycloud" as const : obj['surface'] === "max" ? "max" as const : "live" as const;
  return { surface, persona: text(obj['persona'], 60), userName: text(obj['userName'], 60), customInstructions: text(obj['customInstructions'], 1500), memories, history, failover: obj['failover'] === true, ...(sessionTicket ? { sessionTicket } : {}), ...(handle && handle.length < 200 ? { handle } : {}) };
}