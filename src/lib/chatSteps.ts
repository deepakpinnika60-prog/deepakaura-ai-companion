/** Real work steps shown while AURA answers (ChatGPT-style). Only things the app actually did are listed. */
export type ChatStep = { label: string; done: boolean };

/** Mark every earlier step finished and add the next one (optionally already finished). */
export function nextStep(steps: ChatStep[], label: string, done = false): ChatStep[] {
  return [...steps.map((s) => ({ ...s, done: true })), { label, done }];
}

/** "Read 4 sources · thehindu.com, ndtv.com" — the first two site names, without "www.". */
export function sourcesStep(urls: string[]): string {
  const hosts = [...new Set(urls.map((u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } }).filter(Boolean))];
  const names = hosts.slice(0, 2).join(", ");
  return `Read ${urls.length} source${urls.length === 1 ? "" : "s"}${names ? ` · ${names}` : ""}`;
}

/** "Worked for 4s" / "Worked for 1m 12s". */
export function workedFor(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `Worked for ${s}s` : `Worked for ${Math.floor(s / 60)}m ${s % 60}s`;
}
