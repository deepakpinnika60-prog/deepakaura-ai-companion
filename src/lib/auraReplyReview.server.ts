import type { FleetMsg, Task } from "./auraFleet.server";
import { checkCode, verify } from "./auraCognition.server";
import { checkMathAnswer, unverifiedResearchReply } from "./chatQuality";
import { livePageIssues, needsAnswerReview } from "./chatIntent";
import { conversationReplyLanguage } from "./replyLanguage";
import { echoesQuestion, executionClaims, insufficientDraft, languageIsNegotiated, languageIssue, missingPythonImports, percentOfIssues, repeatsPrevious, unlinkUrls, unsupportedUrls } from "./replyChecks";

const pick = (language: string, tanglish: string, telugu: string, english: string) =>
  /Tanglish/.test(language) ? tanglish : /Telugu/.test(language) ? telugu : english;

/** Shown under a high-assurance answer whose independent check could not run. Honest, never a pass. */
export function uncheckedNote(language: string): string {
  return pick(
    language,
    "_Ee answer ni nenu inkosari independent ga check cheyalekapoyanu; mukhyamaina details ni namme mundu confirm chesukondi._",
    "_ఈ జవాబును నేను మరోసారి స్వతంత్రంగా సరిచూడలేకపోయాను; ముఖ్యమైన వివరాలను నమ్మే ముందు నిర్ధారించుకోండి._",
    "_I couldn't double-check this answer independently, so please confirm the important details before relying on it._",
  );
}

/** One post-completion contract for streaming drafts, fallbacks and JSON text.
 * Review is risk-based: local checks always run; one bounded critic call happens only for code,
 * evidence-backed research, user-requested deep thinking, high-assurance turns or a detected
 * problem. A critic is a model review, never independent proof or weight training.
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
  /** Reasoning level of the turn plan (4 = high assurance: always reviewed). */
  level?: number;
  /** The turn asks for a quantity, so a draft without one is unusable. */
  quantitative?: boolean;
  /** The latest message corrected the previous answer. */
  correction?: boolean;
  /** One bounded second generation, used only when the first draft is unusable. */
  regenerate?: () => Promise<string>;
}): Promise<string> {
  opts.signal.throwIfAborted();
  if (!opts.draft.trim()) throw new Error("The AI service returned an empty answer.");
  const code = opts.task === "code";
  const checks = (answer: string) =>
    code
      ? [...checkCode(answer), ...livePageIssues(opts.question, answer)]
      : [...checkMathAnswer(opts.question, answer), ...percentOfIssues(answer)];
  let draft = opts.draft;
  // Escalation: a deep turn whose first draft is a fragment or misses the asked-for result gets one more attempt.
  if (opts.regenerate && (opts.level ?? 0) >= 3 && !code && insufficientDraft(opts.question, draft, { quantitative: opts.quantitative === true })) {
    const again = await opts.regenerate().catch(() => "");
    opts.signal.throwIfAborted();
    if (again.trim()) draft = again;
  }
  const issues = checks(draft);
  // Fallback wording follows the conversation, so a short follow-up never flips it to English.
  const turns = (opts.messages ?? []).flatMap((m) => (m.role === "user" && typeof m.content === "string" ? [m.content] : []));
  const earlier = turns.at(-1) === opts.question ? turns.slice(0, -1) : turns;
  const language = conversationReplyLanguage(opts.question, earlier);
  const previousAnswer = [...(opts.messages ?? [])].reverse().find((m) => m.role === "assistant" && typeof m.content === "string")?.content as string | undefined;
  // Advisory findings justify one review but never block a usable draft by themselves.
  const advisories = (answer: string): string[] => [
    ...(!code && !opts.appBuild && !languageIsNegotiated(opts.question) ? [languageIssue(language, answer)].flatMap((x) => (x ? [x] : [])) : []),
    ...(opts.correction && previousAnswer && repeatsPrevious(answer, previousAnswer) ? ["The user corrected the previous answer, but this reply repeats it. Apply the user's correction."] : []),
    ...(echoesQuestion(opts.question, answer) ? ["The reply restates the question without answering it."] : []),
    ...(opts.task !== "data" && executionClaims(answer) ? ["The reply says code was run or tested, but nothing was executed in this chat. Remove that claim or say it has not been run."] : []),
    ...(opts.appBuild ? [] : missingPythonImports(answer)),
  ];
  const advice = advisories(draft);
  const assured = (opts.level ?? 0) >= 4;
  let answer = draft;
  const required =
    opts.reviewEvidence ||
    opts.appBuild ||
    code ||
    assured ||
    advice.length > 0 ||
    (!(opts.preVerified && !issues.length) &&
      needsAnswerReview(opts.question, opts.task, opts.thinking === true, issues));
  if (opts.reviewEvidence && !opts.evidence?.trim()) return unverifiedResearchReply(opts.question, earlier);
  let unchecked = false;
  if (required) {
    const checked = await verify({
      question: opts.question,
      draft,
      issues: [...issues, ...advice],
      signal: opts.signal,
      task: opts.task,
      ...(opts.tier ? { tier: opts.tier } : {}),
      ...(opts.evidence ? { evidence: opts.evidence } : {}),
      ...(opts.appBuild ? { appBuild: true } : {}),
      ...(opts.messages ? { messages: opts.messages } : {}),
    });
    if (checked.review === "unavailable") {
      if (opts.reviewEvidence) return unverifiedResearchReply(opts.question, earlier);
      if (code)
        throw new Error(
          "The answer review did not finish. Please retry; no unreviewed draft was shown.",
        );
      // Optional critic availability is not evidence against a usable draft.
      // This preserves text, NOT an approved/verified status. Known failures,
      // evidence-dependent research and executable code still fail closed.
      if (issues.length)
        return pick(language, "Ee answer ni nammakanga verify cheyalekapoyanu.", "ఈ జవాబును నమ్మకంగా నిర్ధారించలేకపోయాను.", "I couldn't reliably verify this answer.");
      unchecked = assured;
    } else answer = checked.answer;
  }
  const remaining = checks(answer);
  if (remaining.length && code)
    throw new Error(
      "The generated code did not pass syntax checks. Please retry; no broken preview was opened.",
    );
  if (remaining.length)
    return pick(language, "Ee calculation ni nammakanga verify cheyalekapoyanu.", "ఈ లెక్కను నమ్మకంగా నిర్ధారించలేకపోయాను.", "I couldn't reliably verify this calculation.");
  // A web address the retrieved sources never contained is not a source: keep the words, drop the link.
  if (opts.reviewEvidence && opts.evidence && /https?:\/\//.test(opts.evidence)) {
    const invented = unsupportedUrls(answer, `${opts.evidence}\n${turns.join("\n")}`);
    if (invented.length) answer = unlinkUrls(answer, invented);
  }
  return unchecked ? `${answer.trimEnd()}\n\n${uncheckedNote(language)}` : answer;
}
