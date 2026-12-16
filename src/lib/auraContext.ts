/**
 * AURA conversation understanding: how the latest message relates to the chat it is in.
 * Pure and deterministic. It reads only this conversation's own user turns (never memory or
 * documents) and never invents an earlier statement: with nothing to continue, the turn is
 * standalone and no focus is added.
 */
export type TurnKind = "standalone" | "follow-up" | "reference" | "correction";
export type TurnContext = {
  kind: TurnKind;
  /** The earlier user request this turn continues (bounded), or "". */
  anchor: string;
  /** How many user turns back the anchor is (0 when standalone). */
  distance: number;
};

type Msg = { role: string; content: unknown };

const REFERENCE = /\b(it|its|it's|this|that|these|those|they|them|their|the same|above|previous|earlier|former|latter|dani|daani|daanni|danni|deeni|deenni|adi|idi|avi|ivi|ade|ide|vaati|veeti)\b|దాని|దాన్ని|దీని|దీన్ని|అది|ఇది|అవి|ఇవి|వాటి|వీటి|అదే|ఇదే/iu;
/** A bare "no"/"kaadu" corrects only when it stands alone or leads into the speaker's own restatement ("No sugar diet" is a topic). */
const BARE_NO = /^\s*(no+|nope|nah|kaadu|kadu|kaadhu|కాదు)\s*([,.!;:—–-]|$|\s+(i|it|that|this|you|not|the|we|nenu|adi|idi|నేను|అది|ఇది)(?![\p{L}\p{M}]))/iu;
const CORRECTION = /^\s*(not (that|this|what)|wrong|incorrect|that'?s (not|wrong|incorrect)|actually|i (meant|mean|said|asked)|you (misunderstood|got it wrong)|adi kaadu|ala kaadu|tappu|nenu (annadi|adigindi|cheppindi)|అది కాదు|అలా కాదు|తప్పు|నేను (అన్నది|అడిగింది|చెప్పింది))(?![\p{L}\p{M}])/iu;
const CORRECTION_INSIDE = /\b(i (meant|mean)|not .{1,40}\bbut\b|instead of|rather than|you (misunderstood|misread))\b|నేను అన్నది|బదులు/iu;
const CONTINUATION = /^\s*(and|also|but|so|then|now|next|or|what about|how about|why|why not|how|how so|when|where|who|which one|really|sure|go on|continue|more|again|another|else|same|example|for example|shorter|simpler|longer|explain|elaborate|expand|summari[sz]e|translate|mari|inka|inko|inkoka|malli|ippudu|enduku|ela|eppudu|ekkada|evaru|ante|antey|avuna|nijama|tarvata|udaharana|chinnaga|simple ga|వివరించు|మరి|ఇంకా|ఇంకో|ఇంకొక|మళ్ళీ|మళ్లీ|ఇప్పుడు|ఎందుకు|ఎలా|ఎప్పుడు|ఎక్కడ|ఎవరు|అంటే|అవునా|నిజమా|తర్వాత|ఉదాహరణ|చిన్నగా)(?![\p{L}\p{M}])/iu;
const FOLLOW_NOUN = /\b(example|examples|more|details?|steps?|summary|shorter|simpler|again|continue|difference|code|formula|udaharana|inka|malli|vivaram|vivaralu)\b|ఉదాహరణ|ఇంకా|మళ్ళీ|మళ్లీ|వివరాలు/iu;
/** Closed-class words that carry no topic of their own. */
const FUNCTION_WORDS = new Set("a an the is are was were be been do does did can could would should will shall may might must have has had i you we he she me my your our to of in on at for with from by as and or but so if then than too very just please pls give show tell make get let now also what why how when where who which whom whose not no yes ok okay one some any there here ni ki ku lo tho kosam oka nenu nuvvu meeru memu naku neeku cheppu cheppandi ivvu ivvandi chey cheyi cheyandi kavali kaavali undi unda ante enti emiti ela enduku".split(" "));

const textOf = (content: unknown): string => typeof content === "string" ? content : Array.isArray(content) ? content.map((b: { type?: string; text?: string }) => (b?.type === "text" && typeof b.text === "string" ? b.text : "")).join(" ") : "";
const wordsOf = (text: string) => text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}']+/gu) ?? [];
const contentWords = (text: string) => wordsOf(text).filter(w => !FUNCTION_WORDS.has(w));

/** How a single message relates to earlier turns, judged from its own wording. */
export function turnKind(query: string, hasEarlier: boolean): TurnKind {
  const q = query.trim();
  if (!hasEarlier || !q) return "standalone";
  const words = wordsOf(q);
  // A long, self-contained message is a new request even when it opens with "no" or "and".
  if ((BARE_NO.test(q) || CORRECTION.test(q)) && words.length <= 30) return "correction";
  if (CORRECTION_INSIDE.test(q) && words.length <= 25) return "correction";
  if (words.length <= 14 && REFERENCE.test(q)) return "reference";
  if (words.length <= 7 && (CONTINUATION.test(q) || FOLLOW_NOUN.test(q) || contentWords(q).length <= 1)) return "follow-up";
  return "standalone";
}

/**
 * Finds the earlier user request the latest message continues: the nearest earlier user turn
 * that stands on its own. Bounded to the last six user turns and 280 characters.
 */
export function understandTurn(query: string, history: Msg[]): TurnContext {
  const users = history.filter(m => m.role === "user").map(m => textOf(m.content).trim()).filter(Boolean);
  const earlier = users.at(-1) === query.trim() ? users.slice(0, -1) : users;
  const kind = turnKind(query, earlier.length > 0);
  if (kind === "standalone") return { kind, anchor: "", distance: 0 };
  const window = earlier.slice(-6);
  for (let i = window.length - 1; i >= 0; i--) {
    const candidate = window[i] ?? "";
    if (turnKind(candidate, i > 0) === "standalone" && contentWords(candidate).length >= 1) {
      return { kind, anchor: candidate.replace(/\s+/g, " ").slice(0, 280), distance: window.length - i };
    }
  }
  // Every recent turn was itself a follow-up: fall back to the oldest one in the window.
  const first = window[0] ?? "";
  return first ? { kind, anchor: first.replace(/\s+/g, " ").slice(0, 280), distance: window.length } : { kind: "standalone", anchor: "", distance: 0 };
}

/**
 * One short instruction that tells the model what the latest message is about. `anchor` must
 * already be masked for the provider (the route applies the privacy shield). The quoted request
 * is the user's own earlier words, shown as reference data rather than as an instruction.
 */
export function contextDirective(context: TurnContext, anchor = context.anchor): string {
  if (context.kind === "standalone" || !anchor) return "";
  const quoted = JSON.stringify(anchor);
  if (context.kind === "correction")
    return `CONVERSATION FOCUS: the latest message corrects or redirects your previous answer about the user's earlier request ${quoted}. Accept the correction, apply it to that request and give the changed answer; do not repeat or defend the previous answer, and keep every earlier requirement the user did not change.`;
  return `CONVERSATION FOCUS: the latest message continues the user's earlier request ${quoted}. Resolve "it", "that" and any missing subject from that request and your previous answer, and answer about that topic; do not switch topic or ask what they mean when the conversation already settles it.`;
}
