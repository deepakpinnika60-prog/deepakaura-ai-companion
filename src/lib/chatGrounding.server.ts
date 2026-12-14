/** One public-data grounding gate for streaming and non-streaming chat. */
export type GroundingGate = { research: boolean; signedIn: boolean; privateContext: boolean; query: string };

/** Pure: Brain V2 / decision permission must be granted and no private context may leave AURA. */
export function publicGroundingAllowed(g: GroundingGate): boolean {
  return g.research && g.signedIn && !g.privateContext && !!g.query.trim() && !g.query.startsWith("@");
}

/** Returns public-API context or null; never calls a provider when the gate is closed. */
export async function publicGrounding(g: GroundingGate, deps?: { needs: (q: string) => boolean; fetch: (q: string) => Promise<string | null> }): Promise<string | null> {
  if (!publicGroundingAllowed(g)) return null;
  const m = deps ? null : await import("./publicApiGrounding.server");
  const d = deps ?? { needs: m!.needsPublicApi, fetch: m!.publicApiGrounding };
  return d.needs(g.query) ? d.fetch(g.query) : null;
}
