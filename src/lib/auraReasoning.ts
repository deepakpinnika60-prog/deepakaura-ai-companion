/**
 * AURA adaptive reasoning: how much thinking, checking and output a turn deserves.
 * Pure and deterministic (no provider call, no I/O) so every decision is testable. The level
 * comes from measurable structure of the request (quantities, relations, constraints, length,
 * code, stakes) plus the controller's intent and the conversation it continues; depth words the
 * user typed only nudge it. A level is a compute budget, never a claim that the answer is right.
 */
import { complexitySignals } from "./auraDeliberation";
import { APP_BUILD_TOKENS } from "./appBuilder";

export type ReasoningLevel = 1 | 2 | 3 | 4;
export type ReasoningEffort = "low" | "medium" | "high";
export type ReasoningPlan = {
  level: ReasoningLevel;
  label: "fast" | "standard" | "deep" | "assured";
  /** Provider reasoning setting, sent only to models that document it. */
  effort: ReasoningEffort;
  /** none: stream as written; deterministic: local checks only; critic: one bounded independent review. */
  review: "none" | "deterministic" | "critic";
  /** Draft silently and show only the checked answer. */
  buffer: boolean;
  /** Two independent solution paths compared before answering (quantitative problems only). */
  deliberate: boolean;
  maxTokens: number;
  /** Extra generation attempts allowed when the first draft is unusable. */
  retries: 0 | 1;
  score: number;
  reasons: string[];
};

export type ReasoningInput = {
  query: string;
  /** Fleet/Brain provider task for this turn. */
  task: string;
  /** Brain intent label (controller or request). */
  intent?: string;
  thinking?: boolean;
  appBuild?: boolean;
  voice?: boolean;
  /** How this turn relates to the conversation, with the earlier request it continues. */
  context?: { kind: "standalone" | "follow-up" | "reference" | "correction"; anchor: string };
};

const count = (text: string, re: RegExp) => (text.match(re) ?? []).length;

const NUMBER_WORDS = /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|lakhs?|crores?|million|billion|half|twice|thrice|double|triple|quarter|dozen|rendu|moodu|nalugu|naalugu|aidu|aaru|edu|enimidi|tommidi|padi|sagam|vanda|veyyi|laksha|koti)\b|రెండు|మూడు|నాలుగు|ఐదు|ఆరు|ఏడు|ఎనిమిది|తొమ్మిది|పది|సగం|వంద|వెయ్యి|లక్ష|కోటి/giu;
const RELATIONS = /\b(\w{2,}er than|more than|less than|fewer than|at least|at most|as (many|much|fast|old|tall) as|remaining|left over|each|every|per|in total|altogether|together|ratio|percent(age)?|average|difference|kante|prathi|mottam|kalipi|migilina|sagatu)\b|%|కంటే|ప్రతి|మొత్తం|కలిపి|మిగిలిన|సగటు|శాతం/giu;
const ASKS_QUANTITY = /\b(how (much|many|long|far|old|fast|tall|often|soon)|what (is|are|was|will be) the (probability|chance|odds|total|average|sum|area|volume|speed|distance|ratio|percentage|profit|loss|interest|cost|price|value|answer)|at what (time|rate|speed)|when (will|do|does|did)|enta|entha|enni|ennallu|ennellu)\b|ఎంత|ఎన్ని|ఎప్పుడు/iu;
const CONSTRAINTS = /\b(if|unless|only|exactly|neither|either|without|except|but|however|given|assuming|such that|so that|must|cannot|can't|within|under|no more than|not more than|before|after|while|whereas|aithe|ayithe|kani|kaani|tappa|lekunda|matrame|okavela|lopala|mundu|tarvata)\b|అయితే|కానీ|తప్ప|లేకుండా|మాత్రమే|ఒకవేళ|లోపల|ముందు|తర్వాత/giu;
const CODE_SHAPE = /```|\bTraceback \(most recent call last\)|^\s*at [\w.$<>]+ \(.+:\d+:\d+\)|\b\w*(Error|Exception)\b\s*:|\b(undefined is not|cannot read propert|segmentation fault|null pointer|stack overflow)\b|[{};]\s*\n.*[{};]\s*\n|\b(def|function|class|import|const|let|var|SELECT|INSERT|UPDATE)\s+\w+.*[({=]/im;
const DEEP_TASK = /\b(prove|proof|derive|derivation|debug|optimi[sz]e|architecture|system design|design (a|an|the|my)|trade-?offs?|strategy|algorithm|time complexity|root cause|refactor|migrat\w+|scal(e|able|ability|ing)|step[- ]by[- ]step|roadmap|plan (a|an|my|the|for)|schedule (a|my|the)|budget for|analy[sz]e|diagnose|nirupinchu|vishleshinchu|plan chey|design chey)\b|నిరూపించు|విశ్లేషించు|ప్రణాళిక|వ్యూహం|డిజైన్|ఆర్కిటెక్చర్/iu;
const DEPTH_MORE = /\b(detail(ed)?|in depth|deep(er|ly)?|thorough(ly)?|comprehensive|carefully|rigorous(ly)?|vivaranga|poorthiga|purtiga|jagrattaga)\b|వివరంగా|పూర్తిగా|జాగ్రత్తగా/iu;
const DEPTH_LESS = /\b(short|brief(ly)?|one line|concise|quick(ly)?|just the answer|tl;?dr|chinnaga|sankshiptanga)\b|చిన్నగా|సంక్షిప్తంగా/iu;
/** Areas where a wrong answer can cost health, money, legal standing, safety or data. */
const STAKES = /\b(dos(e|age|es)|\d+\s?(mg|ml|mcg)|medic(ine|ation|al)|tablets?|pills?|antibiotic|insulin|overdose|side effects?|symptoms?|pregnan\w+|chest pain|blood (pressure|sugar)|diagnos\w+|allerg\w+|legal(ly)?|lawsuit|sue|court|contract|notice period|visa|immigration|divorce|bail|income tax|tax(es|able)?|gst|tds|penalt(y|ies)|invest(ing|ment)?|loan|emi|mortgage|insurance|mutual funds?|stocks?|shares|retirement|savings|wiring|voltage|electric(al|ity)?|gas leak|chemicals?|bleach|production (db|database|server|data)|drop table|rm -rf|delete (all|the|my) (data|database|records|files)|data loss|backup|mandu|mandulu|mathra|vaidyam|pannu|appu|pettubadi|karent)\b|మందు|మాత్ర|డోస్|వైద్య|గర్భ|కోర్టు|చట్ట|పన్ను|లోన్|అప్పు|పెట్టుబడి|బీమా|కరెంట్|విద్యుత్/iu;
const DECISION = /\b(should i|can i|could i|is it (safe|ok|okay|legal|allowed|fine)|am i (allowed|eligible)|do i (need|have) to|what happens if|how (much|many|long|often)|which (one )?(is|should)|safe to|vesukovacha|cheyyocha|cheyacha|tisukovacha|safe aa|manchida|avasarama)\b|వేసుకోవచ్చా|చేయవచ్చా|తీసుకోవచ్చా|సురక్షిత|మంచిదా|అవసరమా/iu;
/** Advice and open-ended asks need a considered answer even when short. */
const OPEN_ENDED = /\b(should|suggest\w*|recommend\w*|tips?|ideas?|advice|how (do|can|should|to)|best way|help me|what (can|should) i|salaha|ela (cheyali|cheyyali|undali)|em cheyali)\b|సలహా|ఎలా చేయాలి|ఏం చేయాలి/iu;
const PURE_ARITHMETIC = /^[\s\d.,+\-*/×÷^%()=?]+$/;
const GREETING = /^(hi+|hello+|hey+|hii+|yo|thanks?|thank you|thx|ok(ay)?|cool|nice|great|good (morning|night|evening|afternoon)|bye|namaste|namaskaram|ela unnav\w*|bagunnava\w*|em chestunnav\w*|హాయ్|హలో|నమస్తే|నమస్కారం|ధన్యవాదాలు|థాంక్స్|సరే|ఎలా ఉన్నావ్?)\b/iu;

const LABEL = { 1: "fast", 2: "standard", 3: "deep", 4: "assured" } as const;

/** Measurable difficulty of one message, without looking at the conversation. */
export function reasoningScore(query: string, task: string): { score: number; quantitative: number; stakes: boolean; reasons: string[] } {
  const q = query.normalize("NFKC");
  const reasons: string[] = [];
  const s = complexitySignals(q);
  const numbers = Math.min(6, s.numbers + count(q, NUMBER_WORDS));
  const relations = Math.min(5, count(q, RELATIONS));
  const asksQuantity = ASKS_QUANTITY.test(q) && numbers >= 1;
  const quantitative = numbers >= 2 || (numbers >= 1 && relations >= 1) ? numbers * 0.75 + relations * 0.8 + (asksQuantity ? 1 : 0) + Math.min(4, s.operators) * 0.5 : 0;
  let score = quantitative;
  if (quantitative) reasons.push(`quantitative:${quantitative.toFixed(1)}`);
  else if (relations >= 2) { score += relations * 0.8; reasons.push(`relations:${relations}`); }
  const constraints = Math.min(5, count(q, CONSTRAINTS));
  if (constraints) { score += constraints * 0.7; reasons.push(`constraints:${constraints}`); }
  score += Math.min(8, s.clauses) * 0.4;
  if (s.words > 120) { score += 3; reasons.push("long"); } else if (s.words > 60) score += 2; else if (s.words > 25) score += 1;
  const questions = count(q, /[?？]/g);
  if (questions >= 2) { score += Math.min(2, questions - 1); reasons.push(`questions:${questions}`); }
  if (CODE_SHAPE.test(q)) { score += 4; reasons.push("code-shape"); }
  if (DEEP_TASK.test(q)) { score += 3.5; reasons.push("deep-task"); }
  if (task === "code") { score += 3; reasons.push("task:code"); }
  else if (task === "reasoning" || task === "document" || task === "data") score += 1;
  if (DEPTH_MORE.test(q)) { score += 2; reasons.push("asked-depth"); }
  if (DEPTH_LESS.test(q)) { score -= 1.5; reasons.push("asked-brief"); }
  const stakes = STAKES.test(q) && task !== "creative" && s.words >= 4 && (DECISION.test(q) || numbers >= 1);
  if (stakes) reasons.push("stakes");
  return { score: Math.max(0, Math.round(score * 10) / 10), quantitative, stakes, reasons };
}

const BUDGET: Record<ReasoningLevel, Pick<ReasoningPlan, "effort" | "review" | "buffer" | "maxTokens" | "retries">> = {
  1: { effort: "low", review: "none", buffer: false, maxTokens: 2048, retries: 0 },
  2: { effort: "low", review: "deterministic", buffer: false, maxTokens: 4096, retries: 0 },
  3: { effort: "medium", review: "deterministic", buffer: false, maxTokens: 6144, retries: 1 },
  4: { effort: "high", review: "critic", buffer: true, maxTokens: 8192, retries: 1 },
};

export function assessReasoning(input: ReasoningInput): ReasoningPlan {
  const query = input.query.trim();
  const own = reasoningScore(query, input.task);
  const reasons = [...own.reasons];
  const words = query.split(/\s+/).filter(Boolean).length;
  let level: ReasoningLevel;
  const pureArithmetic = PURE_ARITHMETIC.test(query) && /\d/.test(query);
  const smallTalk = input.intent === "conversation" || input.intent === "identity" || GREETING.test(query);
  if (pureArithmetic) { level = 1; reasons.push("pure-arithmetic"); }
  else if (own.stakes || own.score >= 10) level = 4;
  else if (own.score >= 4.5 || input.task === "code" || input.appBuild) level = 3;
  else if (own.score < 2 && words <= 12 && (smallTalk || !["reasoning", "code", "document", "data", "creative"].includes(input.task)) && !["explain", "research", "build"].includes(input.intent ?? "") && (smallTalk || !OPEN_ENDED.test(query))) level = 1;
  else level = 2;

  // A turn that continues an earlier request is as hard as what it changes, not as short as it looks.
  const ctx = input.context;
  let deliberate = own.quantitative >= 3 && level >= 3;
  if (ctx && ctx.kind !== "standalone" && ctx.anchor && level < 4) {
    const earlier = reasoningScore(ctx.anchor, input.task);
    const earlierLevel: ReasoningLevel = earlier.stakes || earlier.score >= 10 ? 4 : earlier.score >= 4.5 ? 3 : 2;
    const changes = ctx.kind === "correction" || ctx.kind === "reference";
    const inherited = (changes ? earlierLevel : Math.min(earlierLevel, 2)) as ReasoningLevel;
    if (inherited > level) { level = inherited; reasons.push(`continues:${ctx.kind}`); }
    if (changes && earlier.quantitative >= 3 && level >= 3) deliberate = true;
  }
  if (input.thinking && level < 3) { level = 3; reasons.push("user-thinking"); }
  // Spoken replies stay short and fast; stakes still earn the careful setting.
  if (input.voice && level === 3 && !input.thinking) level = 2;

  const budget = BUDGET[level];
  const code = input.task === "code" || Boolean(input.appBuild);
  return {
    level,
    label: LABEL[level],
    effort: input.thinking ? "high" : budget.effort,
    review: code || input.thinking ? "critic" : pureArithmetic ? "deterministic" : budget.review,
    buffer: budget.buffer || code,
    deliberate: deliberate && !code && !input.voice && ["reasoning", "general", "telugu", "data"].includes(input.task),
    maxTokens: input.appBuild ? APP_BUILD_TOKENS : input.voice ? 600 : input.thinking ? Math.max(8192, budget.maxTokens) : budget.maxTokens,
    retries: budget.retries,
    score: own.score,
    reasons,
  };
}
