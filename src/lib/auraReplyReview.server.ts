import type { FleetMsg, Task } from "./auraFleet.server";
import { checkCode, verify } from "./auraCognition.server";
import { checkMathAnswer, unverifiedResearchReply } from "./chatQuality";
import { livePageIssues, needsAnswerReview } from "./chatIntent";
import { conversationReplyLanguage } from "./replyLanguage";

/** One post-completion contract for streaming drafts, fallbacks and JSON text.
 * A critic is a bounded model review, never independent proof or weight training.
 */
export async function reviewAuraReply(opts: {
  question: string;
  draft: string;
  task: Task;
  signal: AbortSignal;
  tier?: "lite" | "ultra";
  evidence?: string;
  reviewEvidence?: boolean;
  thinking?: boolean;
  appBuild?: boolean;
  preVerified?: boolean;
  messages?: FleetMsg[];
}): Promise<string> {
  opts.signal.throwIfAborted();
  if (!opts.draft.trim()) throw new Error("The AI service returned an empty answer.");
  const checks = (answer: string) =>
    opts.task === "code"
      ? [...checkCode(answer), ...livePageIssues(opts.question, answer)]
      : checkMathAnswer(opts.question, answer);
  const issues = checks(opts.draft);
  // Fallback wording follows the conversation, so a short follow-up never flips it to English.
  const turns = (opts.messages ?? []).flatMap((m) => (m.role === "user" && typeof m.content === "string" ? [m.content] : []));
  const earlier = turns.at(-1) === opts.question ? turns.slice(0, -1) : turns;
  const language = conversationReplyLanguage(opts.question, earlier);
  let answer = opts.draft;
  const required =
    opts.reviewEvidence ||
    opts.appBuild ||
    opts.task === "code" ||
    (!(opts.preVerified && !issues.length) &&
      needsAnswerReview(opts.question, opts.task, opts.thinking === true, issues));
  if (opts.reviewEvidence && !opts.evidence?.trim()) return unverifiedResearchReply(opts.question, earlier);
  if (required) {
    const checked = await verify({
      question: opts.question,
      draft: opts.draft,
      issues,
      signal: opts.signal,
      task: opts.task,
      ...(opts.tier ? { tier: opts.tier } : {}),
      ...(opts.evidence ? { evidence: opts.evidence } : {}),
      ...(opts.appBuild ? { appBuild: true } : {}),
      ...(opts.messages ? { messages: opts.messages } : {}),
    });
    if (checked.review === "unavailable") {
      if (opts.reviewEvidence) return unverifiedResearchReply(opts.question, earlier);
      if (opts.task === "code")
        throw new Error(
          "The answer review did not finish. Please retry; no unreviewed draft was shown.",
        );
      // Optional critic availability is not evidence against a usable draft.
      // This preserves text, NOT an approved/verified status. Known failures,
      // evidence-dependent research and executable code still fail closed.
      if (!issues.length) return opts.draft;
      return /Tanglish/.test(language)
        ? "Ee answer ni nammakanga verify cheyalekapoyanu."
        : /Telugu/.test(language)
          ? "ఈ జవాబును నమ్మకంగా నిర్ధారించలేకపోయాను."
          : "I couldn't reliably verify this answer.";
    }
    answer = checked.answer;
  }
  const remaining = checks(answer);
  if (remaining.length && opts.task === "code")
    throw new Error(
      "The generated code did not pass syntax checks. Please retry; no broken preview was opened.",
    );
  if (remaining.length) {
    return /Tanglish/.test(language)
      ? "Ee calculation ni nammakanga verify cheyalekapoyanu."
      : /Telugu/.test(language)
        ? "ఈ లెక్కను నమ్మకంగా నిర్ధారించలేకపోయాను."
        : "I couldn't reliably verify this calculation.";
  }
  return answer;
}
