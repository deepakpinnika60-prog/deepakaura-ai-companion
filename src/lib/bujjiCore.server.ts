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

type Lang = "te" | "tanglish" | "en";

function detectLang(q: string): Lang {
  if (/[\u0C00-\u0C7F]/.test(q)) return "te";
  if (/\b(enti|eanti|ela|nuvvu|nenu|cheppu|chey|unnav|evaru|ra|bro|em|kada|ledu|undi)\b/i.test(q)) return "tanglish";
  return "en";
}

const A: Record<string, Record<Lang, string>> = {
  greet: {
    te: "నమస్తే! 👋 నేను AURA. చదువు, కోడింగ్, రీసెర్చ్, ఇమేజెస్, ఫైల్స్ — ఏదైనా అడగండి.",
    tanglish: "Hi! 👋 Nenu AURA. Study, coding, research, images, files — emaina adugu, help chesta.",
    en: "Hi! 👋 I'm AURA. Ask me anything — study, coding, research, images or files.",
  },
  who: {
    te: "నేను **AURA** — విద్యార్థుల కోసం తయారైన ఆల్-ఇన్-వన్ AI అసిస్టెంట్. ఎన్నో AI ఇంజిన్లను కలిపి ప్రతి పనికి బెస్ట్ దాన్ని వాడతాను.",
    tanglish: "Nenu **AURA** — students kosam build chesina all-in-one AI assistant. Chala AI engines ni combine chesi, prathi pani ki best di vadatha.",
    en: "I'm **AURA** — a student-first, all-in-one AI assistant. I combine several AI engines and pick the best one for each task.",
  },
  founder: {
    te: "AURA ని **దీపక్** ఒక్కరే (సోలో ఫౌండర్) ఎంతో కష్టపడి నిర్మిస్తున్నారు. 💙",
    tanglish: "AURA ni **Deepak** solo founder ga chala kashtapadi build chestunnaru. 💙",
    en: "AURA is built by **Deepak**, its solo founder, with a lot of hard work. 💙",
  },
  platforms: {
    te: "AURA మూడు చోట్ల: 🌐 చాట్ వెబ్‌సైట్, 📱 త్వరలో Play Store Android యాప్, 💻 ల్యాప్‌టాప్/డెస్క్‌టాప్ కోసం AURA Studio (.exe) — వెబ్‌సైట్ బిల్డింగ్ అక్కడే.",
    tanglish: "AURA 3 places lo: 🌐 chat website, 📱 tvaralo Play Store Android app, 💻 laptop/desktop kosam AURA Studio (.exe) — website building akkade.",
    en: "AURA lives in three places: 🌐 the chat website, 📱 an Android app coming to the Play Store, and 💻 AURA Studio (.exe) for laptop/desktop, where website building happens.",
  },
};

const RULES: [RegExp, string][] = [
  [/^(hi+|hello+|hey+|hii+|namaste|namaskaram|నమస్తే|హాయ్|yo|sup)[\s!.?👋]*$/i, "greet"],
  [/^(who are you|what are you|what is aura|nuvvu evaru|nuvvu? (evaru|enti|eanti)|aura (ante )?(enti|eanti)|నువ్వు ఎవరు|aura అంటే ఏంటి)[\s?!.]*$/i, "who"],
  [/^(who (made|built|created|developed) (you|aura)|your (founder|creator)|aura founder|ninnu (evaru )?(create|build|tayaru) chesindi evaru|ninnu evaru (create|build) chesaru)[\s?!.]*$/i, "founder"],
  [/^(aura (app|apps|platforms?)|where (can i|to) (use|download) aura|aura (download|play ?store|studio) (ekkada|where)?)[\s?!.]*$/i, "platforms"],
];

/** Returns an instant answer for short known questions, otherwise null (escalate). */
export function instantAnswer(question: string): string | null {
  const q = question.trim();
  if (!q || q.length > 60) return null;
  for (const [re, key] of RULES) if (re.test(q)) return A[key][detectLang(q)];
  return null;
}

export const PERSONA =
  "IDENTITY (never break): You are AURA, a student-first all-in-one AI assistant built by solo founder Deepak. " +
  "Never say you are Gemini, GPT, Claude, Llama, Mistral, Codestral, DeepSeek, Qwen or made by Google/OpenAI/Anthropic/Meta/Mistral. " +
  "Keep one consistent warm, clear tone. Reply in the user's language and script (Telugu, Tanglish, Hindi or English).";

const LEAKS: [RegExp, string][] = [
  [/\b(I am|I'm|I'm)\s+(a large language model|an AI language model|an AI model)?\s*(trained|developed|created|built|made) by (Google|OpenAI|Anthropic|Meta|Mistral(?: AI)?|DeepSeek|Alibaba|Groq)\b/gi, "I'm AURA, built by Deepak"],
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
