import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ consent: null as { id: string; granted_at: string } | null, upserts: [] as Record<string, unknown>[], inserts: [] as Record<string, unknown>[], updates: [] as Record<string, unknown>[] }));
vi.mock("../integrations/supabase/client.server", () => {
  const chain = (table: string) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "is"]) q[m] = () => q;
    q["maybeSingle"] = async () => ({ data: table === "aura_learning_consents" ? db.consent : null, error: null });
    q["insert"] = async (row: Record<string, unknown>) => { db.inserts.push(row); return { error: null }; };
    q["update"] = (row: Record<string, unknown>) => { db.updates.push(row); const u: Record<string, unknown> = {}; u["eq"] = () => u; u["then"] = (r: (v: unknown) => void) => r({ error: null }); return u; };
    q["upsert"] = async (row: Record<string, unknown>) => { db.upserts.push(row); return { error: null }; };
    return q;
  };
  return { supabaseAdmin: { from: chain } };
});
import { saveLearningCandidate, setLearningConsent } from "../lib/learningConsent.server";
import { issueTurnReceipt } from "../lib/turnReceipt.server";

const A = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
const turn = (userId: string, prompt: string, privateTurn = false) => issueTurnReceipt({ userId, prompt, privateTurn });
const base = { userId: A, key: "k1", rating: "up" as const, prompt: "How do plants make food?", answer: "Plants use photosynthesis to turn light into sugar." };
beforeEach(() => { vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-signing-secret"); db.consent = null; db.upserts = []; db.inserts = []; db.updates = []; });
afterEach(() => vi.unstubAllEnvs());

describe("learning candidates need consent and a non-private server receipt", () => {
  it("a rating without content, receipt or consent saves nothing", async () => {
    expect(await saveLearningCandidate({ userId: A, key: "k", rating: "up" })).toBe("no_content");
    expect(await saveLearningCandidate(base)).toBe("no_receipt");
    expect(await saveLearningCandidate({ ...base, turn: (await turn(A, base.prompt))! })).toBe("no_consent");
    expect(db.upserts).toHaveLength(0);
  });
  it("a private turn or another user's turn is refused even with consent", async () => {
    db.consent = { id: "c1", granted_at: "2026-12-15T00:00:00Z" };
    expect(await saveLearningCandidate({ ...base, turn: (await turn(A, base.prompt, true))! })).toBe("private_turn");
    expect(await saveLearningCandidate({ ...base, turn: (await turn(B, base.prompt))! })).toBe("no_receipt");
    expect(await saveLearningCandidate({ ...base, prompt: "A different prompt", turn: (await turn(A, base.prompt))! })).toBe("no_receipt");
    expect(db.upserts).toHaveLength(0);
  });
  it("saves a redacted candidate linked to the consent and turn time", async () => {
    db.consent = { id: "c1", granted_at: "2026-12-15T00:00:00Z" };
    const prompt = "Mail me at deepak@example.com about plants";
    expect(await saveLearningCandidate({ ...base, prompt, turn: (await turn(A, prompt))! })).toBe("saved");
    expect(db.upserts).toHaveLength(1);
    expect(db.upserts[0]).toMatchObject({ user_id: A, consent_id: "c1", status: "candidate", rating: "up" });
    expect(String(db.upserts[0]?.["prompt"])).not.toContain("deepak@example.com");
    expect(typeof db.upserts[0]?.["turn_issued_at"]).toBe("string");
  });
  it("document passages are never eligible", async () => {
    db.consent = { id: "c1", granted_at: "2026-12-15T00:00:00Z" };
    const prompt = "DOCUMENT INTELLIGENCE MODE summarise my file";
    expect(await saveLearningCandidate({ ...base, prompt, turn: (await turn(A, prompt))! })).toBe("not_eligible");
  });
  it("grant records one consent row and revoke stamps it", async () => {
    expect(await setLearningConsent(A, true)).toBe(true);
    expect(db.inserts[0]).toMatchObject({ user_id: A, purpose: "model_improvement", source: "settings" });
    db.consent = { id: "c1", granted_at: "2026-12-15T00:00:00Z" };
    expect(await setLearningConsent(A, true)).toBe(true);
    expect(db.inserts).toHaveLength(1);
    expect(await setLearningConsent(A, false)).toBe(false);
    expect(typeof db.updates[0]?.["revoked_at"]).toBe("string");
  });
});
