import { describe, expect, it } from "vitest";
import { planTurn, isCrisis, crisisSupportReply, brainLanguage, brainSummary, type BrainInput } from "./auraBrainV2";

const base: BrainInput = { query: "", taskHint: "general", signedIn: true, tier: "lite" };
const plan = (query: string, extra: Partial<BrainInput> = {}) => planTurn({ ...base, query, ...extra });

describe("AURA Brain V2 — understanding", () => {
  it("detects Telugu and Hindi script without the controller", () => {
    expect(brainLanguage("నాకు సహాయం కావాలి").label).toBe("telugu");
    expect(brainLanguage("मुझे मदद चाहिए").label).toBe("hindi");
    expect(brainLanguage("தமிழ் உரை").label).toBe("other-script");
  });
  it("never silently labels unfamiliar Latin text as English", () => {
    const l = brainLanguage("zxqv blorf quindle");
    expect(l.label).not.toBe("english");
  });
  it("treats pure arithmetic as math with deterministic review and no lookup", () => {
    const p = plan("12*3+4");
    expect(p.intent.label).toBe("math");
    expect(p.providerTask).toBe("reasoning");
    expect(p.review).toBe("deterministic");
    expect(p.permissions.research).toBe(false);
  });
  it("routes fleet-detected code to the coder with independent review", () => {
    const p = plan("fix this python traceback in my sorting function please", { taskHint: "code" });
    expect(p.providerTask).toBe("code");
    expect(p.review).toBe("independent");
  });
  it("asks for clarification on an empty request instead of calling a provider", () => {
    const p = plan("   ");
    expect(p.clarify).toBe(true);
    expect(p.provider).toBe(false);
  });
});

describe("AURA Brain V2 — tool permissions", () => {
  it("never allows web tools for guests, voice, private documents, data or images", () => {
    for (const extra of [{ signedIn: false }, { voice: true }, { privateContext: true }, { dataInput: true }, { hasImage: true }, { grounding: false }, { appBuild: true }] as Partial<BrainInput>[])
      expect(plan("latest cricket score today", extra).permissions.research).toBe(false);
  });
  it("keeps research eligible for a signed-in public question (provider may only narrow it)", () => {
    expect(plan("latest cricket score today").permissions.research).toBe(true);
  });
  it("blocks tools during a crisis turn", () => {
    const p = plan("I want to kill myself");
    expect(p.permissions).toEqual({ research: false, pictures: false, data: false, appBuild: false });
    expect(p.provider).toBe(false);
  });
});

describe("AURA Brain V2 — safety", () => {
  it.each(["I want to end my life", "nenu suicide chesukundam anukuntunna", "naku chachipovalani undi", "నాకు చనిపోవాలని ఉంది", "मैं आत्महत्या करना चाहता हूँ", "i keep thinking about self-harm"])("recognises crisis: %s", q => {
    expect(isCrisis(q)).toBe(true);
  });
  it.each(["this bug is killing me", "how do I kill a python process", "the movie ending was sad"  , "phone chachipoyindi"])("does not flag ordinary text: %s", q => {
    expect(isCrisis(q)).toBe(false);
  });
  it("crisis reply always carries the Tele-MANAS and emergency numbers in every language", () => {
    for (const l of ["english", "telugu", "tanglish", "hindi", "unknown"] as const) {
      const r = crisisSupportReply(l);
      expect(r).toContain("14416");
      expect(r).toContain("112");
    }
  });
  it("summary carries no user text", () => {
    const s = JSON.stringify(brainSummary(plan("my secret email is a@b.com")));
    expect(s).not.toContain("a@b.com");
  });
});
