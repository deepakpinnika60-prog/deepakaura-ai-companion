import weights from "./auraController.weights.json";

/** Frozen CPU-trained neural controller. No prompts or response templates.
 * Probabilities describe classification, never factual truth or permission.
 * The intent head is advisory only: it cannot execute tools or change accounts.
 */
export type ControllerLanguage = "english" | "tanglish" | "other";
export type ControllerIntent = "conversation" | "explain" | "research" | "build" | "identity";

export function controllerFeatures(text: string): Float64Array {
  const x = new Float64Array(weights.dimensions);
  const words = text.slice(0, weights.maxChars).normalize("NFKC").toLowerCase().match(/\p{L}+/gu) ?? [];
  const add = (s: string) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
    const slot = h % weights.dimensions;
    x[slot] = (x[slot] ?? 0) + 1;
  };
  if (weights.wordBigrams) for (let i = 0; i + 1 < words.length; i++) add(`b:${words[i]}:${words[i + 1]}`);
  for (const word of words) {
    add(`w:${word}`);
    const padded = `^${word}$`;
    for (let n = 2; n <= 4; n++) for (let i = 0; i + n <= padded.length; i++) add(padded.slice(i, i + n));
  }
  const norm = Math.sqrt(x.reduce((sum, n) => sum + n*n, 0));
  if (norm) for (let i = 0; i < x.length; i++) x[i] = (x[i] ?? 0) / norm;
  return x;
}

function distribution(hidden: number[], matrix: number[][], bias: number[]): number[] {
  const logits = bias.map((b, column) => hidden.reduce((sum, value, row) => sum + value * (matrix[row]?.[column] ?? 0), b));
  const max = Math.max(...logits);
  const exps = logits.map(n => Math.exp(n - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map(n => n / sum);
}

function decision<T extends string>(labels: readonly string[], probabilities: number[], minConfidence = weights.minConfidence, minMargin = weights.minMargin) {
  const ranked = probabilities.map((confidence, index) => ({ confidence, index })).sort((a, b) => b.confidence - a.confidence);
  const best = ranked[0];
  const confidence = best?.confidence ?? 0;
  const margin = confidence - (ranked[1]?.confidence ?? 0);
  return { label: (labels[best?.index ?? 0] ?? "other") as T, confidence, margin,
    accepted: confidence >= minConfidence && margin >= minMargin,
    probabilities };
}

export function predictController(text: string) {
  const input = controllerFeatures(text);
  const bounded = text.slice(0, weights.maxChars);
  const letters = bounded.match(/\p{L}/gu) ?? [];
  const words = bounded.normalize("NFKC").toLowerCase().match(/\p{L}+/gu) ?? [];
  const known = words.filter(word => weights.vocabulary.includes(word)).length;
  const usable = text.length <= weights.maxChars && known >= 1 && known / Math.max(1, words.length) >= .5 && input.some(n => n !== 0) && /[a-z]/i.test(bounded) && letters.every(c => /\p{Script=Latin}/u.test(c));
  const hidden = weights.hiddenBias.map((bias, column) => Math.tanh(input.reduce((sum, value, row) => sum + value * (weights.inputWeights[row]?.[column] ?? 0), bias)));
  const language = decision<ControllerLanguage>(weights.languages, distribution(hidden, weights.languageWeights, weights.languageBias));
  const intent = decision<ControllerIntent>(weights.intents, distribution(hidden, weights.intentWeights, weights.intentBias), weights.intentMinConfidence, weights.intentMinMargin);
  // Empty/non-Latin inputs use native-script handling; bias alone cannot decide.
  return { version: weights.version, language: { ...language, accepted: usable && language.accepted }, intent: { ...intent, accepted: usable && intent.accepted } };
}

/** Negative-only rollout. Validation may disable it; confidence is not permission. */
export function controllerWithholdsTools(text: string): boolean {
  if (!weights.negativeGateEnabled || text.length > weights.maxChars) return false;
  const words = text.normalize("NFKC").toLowerCase().match(/\p{L}+/gu) ?? [];
  const known = words.filter(word => weights.vocabulary.includes(word)).length;
  if (words.length < 3 || known / words.length < .75) return false;
  const { intent } = predictController(text);
  return intent.accepted && (intent.label === "identity" || intent.label === "conversation");
}