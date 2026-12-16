/**
 * Deterministic checks on a drafted reply. Each returns plain findings; none calls a model.
 * "Advisory" findings justify one bounded review but never block a usable draft on their own.
 */
import { safeMath } from "./auraBrain";

const letters = (text: string) => [...text.replace(/```[\s\S]*?```/g, " ").replace(/`[^`\n]*`/g, " ").replace(/https?:\S+/g, " ")].filter(c => /[\p{L}\p{M}]/u.test(c));
const share = (chars: string[], re: RegExp) => chars.filter(c => re.test(c)).length / Math.max(1, chars.length);

/**
 * Whether prose is written in the script the conversation calls for. `expected` is a
 * conversationReplyLanguage label. Only determinate expectations are judged, and only on
 * enough prose to be sure; code, links and short replies are never flagged.
 */
export function languageIssue(expected: string, answer: string, minLetters = 60): string | null {
  const chars = letters(answer);
  if (chars.length < minLetters) return null;
  const telugu = share(chars, /[\u0C00-\u0C7F]/), devanagari = share(chars, /[\u0900-\u097F]/), latin = share(chars, /\p{Script=Latin}/u);
  if (/^Telugu \(Telugu script\)/.test(expected) && telugu < 0.15) return "The reply must be written in Telugu script, as the user wrote; it is not.";
  if (/Tanglish/.test(expected) && telugu > 0.5) return "The user writes Telugu in English letters (Tanglish); reply the same way, not in Telugu script.";
  if (expected === "Hindi" && devanagari < 0.15) return "The reply must be written in Hindi (Devanagari), as the user wrote; it is not.";
  if (expected === "English" && latin < 0.5) return "The user asked for English; the reply is not in English.";
  return null;
}

/** The user said which language to use, or asked for a translation: script alone cannot judge the reply. */
export function languageIsNegotiated(question: string): boolean {
  return /\b(translat\w*|in (english|telugu|hindi|tamil|kannada|malayalam|tanglish)|english|hindi|meaning|pronounc\w*|transliterat\w*)\b|ఇంగ్లీష్|ఆంగ్ల|హిందీ|తమిళ|అనువ|అర్థం|అర్ధం|లిపి/iu.test(question);
}

const tokens = (text: string) => new Set(text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []);
export function overlap(a: string, b: string): number {
  const x = tokens(a), y = tokens(b);
  if (!x.size || !y.size) return 0;
  let both = 0;
  for (const t of x) if (y.has(t)) both++;
  return both / (x.size + y.size - both);
}

/** After a correction, saying the same thing again ignores the user. */
export function repeatsPrevious(answer: string, previous: string): boolean {
  return answer.trim().length >= 80 && previous.trim().length >= 80 && overlap(answer, previous) >= 0.9;
}

/** A reply that only hands the question back answers nothing. */
export function echoesQuestion(question: string, answer: string): boolean {
  const q = tokens(question);
  if (q.size < 6) return false;
  return answer.trim().length <= question.trim().length * 1.3 && overlap(question, answer) >= 0.85;
}

const URL_RE = /https?:\/\/[^\s<>()\]"']+/g;
const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };

/** Web addresses in the reply whose site appears nowhere in the supplied evidence or the conversation. */
export function unsupportedUrls(answer: string, allowed: string): string[] {
  const known = new Set((allowed.match(URL_RE) ?? []).map(host).filter(Boolean));
  const prose = answer.replace(/```[\s\S]*?```/g, " ");
  return [...new Set((prose.match(URL_RE) ?? []).map(u => u.replace(/[.,;:!?]+$/, "")).filter(u => { const h = host(u); return h && !known.has(h); }))];
}

/** Keep the words, drop an address nothing supports: a link the evidence never contained is not a source. */
export function unlinkUrls(answer: string, urls: string[]): string {
  let out = answer;
  for (const url of urls) {
    const escaped = url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`!\\[[^\\]]*\\]\\(${escaped}[^)]*\\)`, "g"), "")
      .replace(new RegExp(`\\[([^\\]]+)\\]\\(${escaped}[^)]*\\)`, "g"), "$1")
      .replace(new RegExp(`<?${escaped}>?`, "g"), "");
  }
  return out.replace(/[ \t]+([.,;:])/g, "$1").replace(/\(\s*\)/g, "").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/** Text that says code was run. Chat replies are written, not executed, unless a tool reported output. */
export function executionClaims(answer: string): boolean {
  const prose = answer.replace(/```[\s\S]*?```/g, " ");
  return /\b(i (have )?(ran|run|executed|tested|verified|compiled) (this|the|your|it|that)|when i (ran|run|executed|tested) (this|the|it)|i('ve| have) (run|executed|tested) (this|the|it)|after running (this|the|it),? i (got|get|saw)|nenu (run|test|execute) ches(anu|a|i)|run chesi chus(anu|a))\b|నేను (రన్|టెస్ట్) చేశాను|రన్ చేసి చూశాను/iu.test(prose);
}

/** "N% of M is R" statements whose result is not N% of M (rounding to the shown decimals is fine). */
export function percentOfIssues(answer: string): string[] {
  const issues: string[] = [];
  const clean = answer.replace(/```[\s\S]*?```/g, "").replace(/(?<=\d),(?=\d{3}(?:\D|$))/g, "");
  for (const hit of clean.matchAll(/(?<![\w.])(\d+(?:\.\d+)?)\s*%\s+of\s+(?:[₹$€£]|rs\.?\s*)?(\d+(?:\.\d+)?)\s+(?:is|=|equals|comes to|gives)\s+(?:[₹$€£]|rs\.?\s*)?(-?\d+(?:\.\d+)?)(?![\d.]*\s*%)/gi)) {
    const [, pct, base, stated] = hit;
    if (!pct || !base || !stated) continue;
    const expected = safeMath(`${pct}*${base}/100`);
    if (expected === null) continue;
    const decimals = stated.split(".")[1]?.length ?? 0;
    const diff = Math.abs(expected - Number(stated));
    if (decimals ? diff >= 10 ** -decimals - 1e-9 : diff > Math.max(0.5, Math.abs(expected) * 1e-8)) issues.push(`${pct}% of ${base} = ${Number(expected.toFixed(6))}, not ${stated}`);
  }
  return issues.slice(0, 4);
}

const PY_MODULES: Record<string, RegExp> = {
  np: /\bimport numpy as np\b/, pd: /\bimport pandas as pd\b/, plt: /\bimport matplotlib\.pyplot as plt\b|\bfrom matplotlib import pyplot as plt\b/,
  math: /\bimport math\b|\bfrom math import\b/, random: /\bimport random\b|\bfrom random import\b/, json: /\bimport json\b/, os: /\bimport os\b/,
  sys: /\bimport sys\b/, re: /\bimport re\b/, time: /\bimport time\b|\bfrom time import\b/, requests: /\bimport requests\b/,
};

/** Complete-looking Python (it defines or imports something) that uses a standard module it never imports. */
export function missingPythonImports(answer: string): string[] {
  const blocks = [...answer.matchAll(/```(?:python|py)(?:[ \t]+[^\n]*)?\n([\s\S]*?)```/gi)].map(m => m[1] ?? "");
  const code = blocks.join("\n");
  if (!code || !/^\s*(import |from \w+ import |def |class )/m.test(code)) return [];
  const bare = code.replace(/(["'])(?:\\.|(?!\1).)*\1/g, "").replace(/#.*$/gm, "");
  return Object.entries(PY_MODULES).filter(([name, imported]) => new RegExp(`(?<![\\w.])${name}\\.\\w+\\(`).test(bare) && !imported.test(code) && !new RegExp(`\\b${name}\\s*=`).test(bare) && !new RegExp(`\\bimport \\w+(\\.\\w+)* as ${name}\\b`).test(code)).map(([name]) => `Python code uses ${name}. without importing it`);
}

/** A quantity was asked for and the draft never states one, or the draft is only a fragment. */
export function insufficientDraft(question: string, draft: string, opts: { quantitative: boolean }): boolean {
  const text = draft.replace(/```[\s\S]*?```/g, "x".repeat(60)).trim();
  if (text.length < 25) return true;
  return opts.quantitative && !/\d/.test(text);
}
