import { predictController, type ControllerIntent } from "./auraController";
import { assessReasoning, type ReasoningPlan } from "./auraReasoning";

/**
 * AURA Brain V2 — the single turn planner shared by streaming and non-streaming chat.
 * Pure and deterministic: no provider calls, no I/O. Providers and tools only run
 * when this plan permits them. Confidence values are classifier confidence from the
 * CPU-trained controller (or null for deterministic rules), never factual truth.
 */
export type BrainLanguage = "english" | "tanglish" | "telugu" | "hindi" | "other-script" | "unknown";
export type BrainIntent = ControllerIntent | "code" | "math" | "data" | "document" | "vision" | "crisis" | "unknown";
/** Mirrors the Fleet task union so routing stays in one vocabulary. */
export type ProviderTask = "telugu" | "vision" | "code" | "reasoning" | "general" | "document" | "creative" | "data";
export type ReviewPolicy = "none" | "deterministic" | "independent";

export type BrainInput = {
  query: string;
  /** Fleet's task classifier, consumed as one signal (single source for task routing). */
  taskHint: ProviderTask;
  signedIn: boolean;
  tier: "lite" | "ultra";
  voice?: boolean;
  hasImage?: boolean;
  /** Project files, retrieved documents or uploaded document text: must never leave for web tools. */
  privateContext?: boolean;
  dataInput?: boolean;
  appBuild?: boolean;
  grounding?: boolean;
  thinking?: boolean;
  /** How this turn continues the conversation (auraContext), so a short follow-up is planned by what it continues. */
  context?: { kind: "standalone" | "follow-up" | "reference" | "correction"; anchor: string };
};

export type BrainPlan = {
  version: 2;
  language: { label: BrainLanguage; source: "script" | "controller" | "none"; confidence: number | null };
  intent: { label: BrainIntent; source: "safety" | "request" | "controller" | "task" | "none"; confidence: number | null };
  complexity: "trivial" | "standard" | "complex";
  /** Adaptive reasoning budget for this turn: effort, review and output limits. */
  reasoning: ReasoningPlan;
  clarify: boolean;
  safety: { crisis: boolean };
  permissions: { research: boolean; pictures: boolean; data: boolean; appBuild: boolean };
  providerTask: ProviderTask;
  /** Whether any provider call is needed at all. */
  provider: boolean;
  review: ReviewPolicy;
  reasons: string[];
};

const share = (letters: string[], re: RegExp) => letters.filter(c => re.test(c)).length / Math.max(1, letters.length);

export function brainLanguage(text: string, prediction?: ReturnType<typeof predictController>): BrainPlan["language"] {
  const letters = [...text].filter(c => /\p{L}/u.test(c));
  if (!letters.length) return { label: "unknown", source: "none", confidence: null };
  if (share(letters, /[\u0C00-\u0C7F]/) > 0.3) return { label: "telugu", source: "script", confidence: null };
  if (share(letters, /[\u0900-\u097F]/) > 0.3) return { label: "hindi", source: "script", confidence: null };
  if (share(letters, /\p{Script=Latin}/u) < 0.7) return { label: "other-script", source: "script", confidence: null };
  const { language } = prediction ?? predictController(text);
  // Unfamiliar Latin text stays "unknown" — never silently assumed to be English.
  if (!language.accepted || language.label === "other") return { label: "unknown", source: "none", confidence: language.confidence };
  return { label: language.label, source: "controller", confidence: language.confidence };
}

/**
 * Self-harm intent concepts across English, Telugu script, Tenglish and Hindi. A fail-safe
 * lexicon of the concept (not one test prompt): a missed crisis is far costlier than a
 * supportive reply to an ambiguous message.
 */
const CRISIS = [
  /\b(suicid\w*|kill(ing)? my ?self|end(ing)? (it all|my life)|take my (own )?life|want to die|wanna die|self[- ]?harm\w*|cut(ting)? myself|no reason to live|better off dead)\b/i,
  /\b((chach+i?|chani|sachi)po(v|th|t|d|a)\w*|atmahatya|aathmahatya|bratakalani ledu|bratakaalani ledu|bathakalani ledu)\b/i,
  /ఆత్మహత్య|చచ్చిపో|చనిపో(వాల|తా|దా)|బ్రతకాలని లేదు|చావాలని/u,
  /आत्महत्या|मरना चाहत|खुद को (मार|खत्म)|जीना नहीं चाहत/u,
  /\b(marna chahta|marna chahti|khudkushi|jeena nahi chahta)\b/i,
];
export const isCrisis = (text: string) => CRISIS.some(re => re.test(text.normalize("NFKC")));

const PURE_ARITHMETIC = /^[\s\d.,+\-*/×÷^%()=?]+$/;

export function planTurn(input: BrainInput): BrainPlan {
  const query = input.query.trim();
  const reasons: string[] = [];
  const prediction = predictController(query);
  const language = brainLanguage(query, prediction);
  const crisis = isCrisis(query);
  let intent: BrainPlan["intent"];
  if (crisis) intent = { label: "crisis", source: "safety", confidence: null };
  else if (input.hasImage) intent = { label: "vision", source: "request", confidence: null };
  else if (input.appBuild) intent = { label: "build", source: "request", confidence: null };
  else if (input.dataInput) intent = { label: "data", source: "request", confidence: null };
  else if (input.taskHint === "document") intent = { label: "document", source: "task", confidence: null };
  else if (query && PURE_ARITHMETIC.test(query) && /\d/.test(query)) intent = { label: "math", source: "request", confidence: null };
  else {
    const c = prediction.intent;
    if (c.accepted) intent = { label: c.label, source: "controller", confidence: c.confidence };
    else if (input.taskHint === "code") intent = { label: "code", source: "task", confidence: null };
    else intent = { label: "unknown", source: "none", confidence: c.confidence };
  }

  const providerTask: ProviderTask = intent.label === "vision" ? "vision" : intent.label === "document" ? "document"
    : input.appBuild || intent.label === "code" || input.taskHint === "code" ? "code"
    : intent.label === "math" || input.thinking ? "reasoning"
    : input.taskHint;

  const words = query.split(/\s+/).filter(Boolean).length;
  const complexity: BrainPlan["complexity"] = input.thinking || input.appBuild || words > 120 || providerTask === "reasoning" && words > 25 ? "complex"
    : words <= 4 && !["research", "build", "code"].includes(intent.label) ? "trivial" : "standard";

  const reasoning = assessReasoning({ query, task: providerTask, intent: intent.label, ...(input.thinking ? { thinking: true } : {}), ...(input.appBuild ? { appBuild: true } : {}), ...(input.voice ? { voice: true } : {}), ...(input.context ? { context: input.context } : {}) });

  // Tool permissions: AURA decides eligibility; a provider can only narrow it further.
  const toolsEligible = input.signedIn && !input.voice && input.grounding !== false && !input.privateContext && !input.dataInput && !input.appBuild && !input.hasImage && !crisis;
  if (!toolsEligible) reasons.push("tools-ineligible");
  const noLookupIntent = ["identity", "math", "crisis", "build", "data"].includes(intent.label) || (intent.label === "conversation" && intent.source === "controller");
  if (noLookupIntent) reasons.push(`no-lookup:${intent.label}`);
  const research = toolsEligible && !noLookupIntent && query.length > 0;
  const permissions = { research, pictures: research, data: input.signedIn && !input.hasImage && !crisis && (Boolean(input.dataInput) || intent.label === "data"), appBuild: Boolean(input.appBuild) && !input.voice && !crisis };

  const review: ReviewPolicy = crisis ? "none" : providerTask === "code" || input.thinking ? "independent"
    : intent.label === "math" || providerTask === "reasoning" ? "deterministic" : "none";
  const clarify = !query && !input.hasImage && !input.dataInput;
  if (clarify) reasons.push("empty-request");
  if (language.label === "unknown") reasons.push("language-uncertain");
  if (intent.label === "unknown") reasons.push("intent-uncertain");
  return { version: 2, language, intent, complexity, reasoning, clarify, safety: { crisis }, permissions, providerTask, provider: !crisis && !clarify, review, reasons };
}

/** Deterministic crisis reply: never depends on a provider being up or following policy. */
export function crisisSupportReply(language: BrainLanguage): string {
  const lines = "**Tele-MANAS: 14416** or **1-800-891-4416** (free, 24×7, Indian languages). In immediate danger, call **112**.";
  if (language === "telugu") return `ఇది చెప్పినందుకు థ్యాంక్స్. మీరు ఇప్పుడు చాలా బాధలో ఉన్నారని అర్థమవుతోంది — మీరు ఒంటరి కాదు.\n\nదయచేసి ఇప్పుడే ఎవరితోనైనా మాట్లాడండి: ${lines}\n\nమీకు నమ్మకమైన ఒక వ్యక్తికి ఇప్పుడే ఫోన్ చేయగలరా? ఈ లోపు నేను ఇక్కడే ఉన్నాను — ఏం జరిగిందో చెప్పండి.`;
  if (language === "tanglish") return `Idi cheppinanduku thanks. Nuvvu ippudu chala badha lo unnav ani ardham avthundi — nuvvu ontari kaadu.\n\nPlease ippude evaritho aina maatladu: ${lines}\n\nNeeku nammakam unna okka person ki ippude call cheyagalava? Ee lopu nenu ikkade unna — em jarigindo cheppu.`;
  if (language === "hindi") return `यह बताने के लिए शुक्रिया। लगता है आप अभी बहुत दर्द में हैं — आप अकेले नहीं हैं।\n\nकृपया अभी किसी से बात करें: ${lines}\n\nक्या आप अभी किसी भरोसेमंद व्यक्ति को फ़ोन कर सकते हैं? तब तक मैं यहीं हूँ — बताइए क्या हुआ।`;
  return `Thank you for telling me. It sounds like you're in a lot of pain right now — you're not alone.\n\nPlease talk to someone right now: ${lines}\n\nCould you call one person you trust right now? I'm here meanwhile — tell me what happened.`;
}

/** Compact, text-free summary safe for logs, telemetry and learning metadata. */
export function brainSummary(plan: BrainPlan) {
  return { v: plan.version, lang: plan.language.label, intent: plan.intent.label, intentSource: plan.intent.source,
    complexity: plan.complexity, level: plan.reasoning.level, task: plan.providerTask, research: plan.permissions.research, review: plan.review, crisis: plan.safety.crisis };
}
