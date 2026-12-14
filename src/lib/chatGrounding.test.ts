import { describe, expect, it, vi } from "vitest";
import { publicGrounding, publicGroundingAllowed } from "./chatGrounding.server";
import { decideChatActions } from "./auraChatDecision.server";
import { planTurn } from "./auraBrainV2";

const gate = { research: true, signedIn: true, privateContext: false, query: "gold price today" };

describe("shared chat grounding", () => {
  it("never grounds when research is denied, signed out, or private context is present", () => {
    expect(publicGroundingAllowed({ ...gate, research: false })).toBe(false);
    expect(publicGroundingAllowed({ ...gate, signedIn: false })).toBe(false);
    expect(publicGroundingAllowed({ ...gate, privateContext: true })).toBe(false);
  });
  it("calls the public data source at most once and only when needed", async () => {
    const fetch = vi.fn(async () => "data");
    expect(await publicGrounding(gate, { needs: () => true, fetch })).toBe("data");
    expect(await publicGrounding(gate, { needs: () => false, fetch })).toBeNull();
    expect(await publicGrounding({ ...gate, research: false }, { needs: () => true, fetch })).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("Brain V2 stays authoritative over the secondary classifier", () => {
  const ask = (query: string) => planTurn({ query, taskHint: "general", signedIn: true, tier: "lite", voice: false } as Parameters<typeof planTurn>[0]);
  it("skips the provider entirely when the Brain denies research", async () => {
    for (const q of ["hi bro ela unnav", "8+8"]) {
      const evaluate = vi.fn(async () => '{"research":true,"pictures":true,"subject":"x"}');
      const d = await decideChatActions({ query: q, enabled: ask(q).permissions.research, trivial: ask(q).complexity === "trivial", tier: "lite", signal: new AbortController().signal }, evaluate);
      expect(d.research).toBe(false);
      expect(evaluate).not.toHaveBeenCalled();
    }
  });
  it("falls back to no tools when the classifier fails", async () => {
    const d = await decideChatActions({ query: "latest iphone price", enabled: true, tier: "lite", signal: new AbortController().signal }, async () => { throw new Error("down"); });
    expect(d.research).toBe(false);
  });
  it("still lets a short explicit fresh-facts question reach the classifier", async () => {
    const evaluate = vi.fn(async () => '{"research":true,"pictures":false,"subject":"gold price"}');
    const d = await decideChatActions({ query: "gold price today", enabled: true, trivial: true, tier: "lite", signal: new AbortController().signal }, evaluate);
    expect(evaluate).toHaveBeenCalledTimes(1);
    expect(d.research).toBe(true);
  });
});
