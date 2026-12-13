import { predictController } from "./auraController";

/** Native script is measured directly; Roman Telugu uses CPU-trained weights.
 * Uncertain predictions do not force a Telugu-specific provider.
 */

export function isTeluguOrTanglish(text: string): boolean {
  if (/[\u0C00-\u0C7F]/.test(text)) return true;
  const { language } = predictController(text);
  return language.accepted && language.label === "tanglish";
}
