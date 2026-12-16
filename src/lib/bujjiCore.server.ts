/**
 * AURA Bujji Core — a tiny deterministic "mini brain" in front of the fleet.
 *  - instantAnswer(): answers only short, well-known questions (greetings, who
 *    are you, who built AURA, platforms) with zero latency and zero quota.
 *    Anything else returns null and escalates to external engines, so quality
 *    of real questions never drops.
 *  - PERSONA: one identity anchor injected for every engine, so switching
 *    providers never changes tone or identity.
 *  - scrub(): removes provider self-identification leaks from engine output.
 */

/** Conversation is never answered from templates; the model replies to every message. */
export function instantAnswer(_question: string): string | null {
  return null;
}

export const PERSONA =
  "IDENTITY (never break): You are AURA, an AI assistant developed by Neuron, the company founded by Deepak Pinnika. " +
  "Never say you are Gemini, GPT, Claude, Llama, Mistral, Codestral, DeepSeek, Qwen or made by Google/OpenAI/Anthropic/Meta/Mistral. " +
  "Keep one consistent warm, clear tone. Reply in the user's language and script (Telugu, Tanglish, Hindi or English).";

const LEAKS: [RegExp, string][] = [
  [/\b(I am|I'm|I'm)\s+(a large language model|an AI language model|an AI model)?\s*(trained|developed|created|built|made) by (Google|OpenAI|Anthropic|Meta|Mistral(?: AI)?|DeepSeek|Alibaba|Groq)\b/gi, "I'm AURA, developed by Neuron"],
  [/\b(I am|I'm)\s+(Gemini|ChatGPT|GPT-?\d[\w.-]*|Claude|Llama[\w.-]*|Mistral|Codestral|DeepSeek[\w.-]*|Qwen[\w.-]*)\b/gi, "I'm AURA"],
  [/\bAs an AI language model,?\s*/gi, ""],
];

/** Removes provider self-identification from a complete chunk of text. */
export function scrub(text: string): string {
  let out = text;
  for (const [re, rep] of LEAKS) out = out.replace(re, rep);
  return out;
}

/**
 * Streaming scrubber: holds back a short tail so leak phrases split across
 * deltas are still caught. Call push() per delta and flush() at the end.
 */
export function createScrubber(hold = 80) {
  let buf = "";
  return {
    push(t: string): string {
      buf += t;
      if (buf.length <= hold) return "";
      const cut = buf.lastIndexOf(" ", buf.length - hold);
      if (cut <= 0) return "";
      const out = scrub(buf.slice(0, cut));
      buf = buf.slice(cut);
      return out;
    },
    flush(): string {
      const out = scrub(buf);
      buf = "";
      return out;
    },
  };
}
