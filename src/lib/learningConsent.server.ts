/**
 * Explicit learning consent and candidate collection (server-only writes).
 * A rating alone is never consent: a candidate is saved only when the user has an active,
 * server-recorded consent AND the prompt carries a valid non-private turn receipt.
 * Collection is separate from admin approval and from any training run.
 */
import { eligibleExample, redactForTraining } from "./auraLearning";
import { verifyTurnReceipt } from "./turnReceipt.server";

export const LEARNING_PURPOSE = "model_improvement";
export const LEARNING_POLICY_VERSION = "2026-12-15";

export async function activeLearningConsent(userId: string): Promise<{ id: string; granted_at: string } | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("aura_learning_consents").select("id,granted_at")
    .eq("user_id", userId).eq("purpose", LEARNING_PURPOSE).is("revoked_at", null).maybeSingle();
  if (error) throw new Error("Couldn't read your learning preference.");
  return data;
}

/** Grant records a new consent row; revoke stamps the active row. Both are idempotent. */
export async function setLearningConsent(userId: string, granted: boolean): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const current = await activeLearningConsent(userId);
  if (granted) {
    if (current) return true;
    const { error } = await supabaseAdmin.from("aura_learning_consents").insert({ user_id: userId, purpose: LEARNING_PURPOSE, policy_version: LEARNING_POLICY_VERSION, source: "settings" });
    // A parallel grant already holds the single active row.
    if (error && error.code !== "23505") throw new Error("Couldn't save your learning preference.");
    return true;
  }
  if (!current) return false;
  const { error } = await supabaseAdmin.from("aura_learning_consents").update({ revoked_at: new Date().toISOString() }).eq("id", current.id).eq("user_id", userId);
  if (error) throw new Error("Couldn't save your learning preference.");
  return false;
}

export type CandidateOutcome = "saved" | "no_content" | "no_receipt" | "private_turn" | "no_consent" | "not_eligible" | "failed";

export async function saveLearningCandidate(input: {
  userId: string; key: string; rating: "up" | "down"; prompt?: string | undefined; answer?: string | undefined; turn?: string | undefined;
  provider?: string | null | undefined; model?: string | null | undefined;
}): Promise<CandidateOutcome> {
  if (!input.prompt || !input.answer) return "no_content";
  const receipt = await verifyTurnReceipt(input.turn, { userId: input.userId, prompt: input.prompt });
  if (!receipt.ok) return receipt.reason === "private" ? "private_turn" : "no_receipt";
  let consent: Awaited<ReturnType<typeof activeLearningConsent>>;
  try { consent = await activeLearningConsent(input.userId); } catch { return "failed"; }
  if (!consent) return "no_consent";
  const example = { prompt: redactForTraining(input.prompt), answer: redactForTraining(input.answer) };
  if (!eligibleExample(example)) return "not_eligible";
  const { brainSummary, planTurn } = await import("./auraBrainV2");
  const brain = brainSummary(planTurn({ query: input.prompt, taskHint: "general", signedIn: true, tier: "lite" }));
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("aura_learning_examples").upsert({
    user_id: input.userId, message_key: input.key, ...example, rating: input.rating, provider: input.provider ?? null, model: input.model ?? null,
    brain: brain as never, status: "candidate", consent_id: consent.id, turn_issued_at: new Date(receipt.issuedAt).toISOString(), updated_at: new Date().toISOString(),
  }, { onConflict: "user_id,message_key" });
  if (error) { console.error("[learning] save", error.message); return "failed"; }
  return "saved";
}
