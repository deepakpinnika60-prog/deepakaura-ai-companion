/**
 * Script-drift guard. Multilingual provider models occasionally slip a word of an unrelated
 * writing system (most often Chinese) into a Telugu, Tanglish, Hindi or English answer. A script
 * counts as drift only when nothing in the conversation called for it: the user never wrote in
 * it, no supplied context contains it and the user did not ask about that language or about
 * translation, scripts or spelling. Code, quoted and bracketed text are always preserved, and an
 * answer written mostly in such a script is left alone because that is not an accidental slip.
 */
export type DriftScript = "han" | "kana" | "hangul" | "cyrillic" | "thai";
const ALL: DriftScript[] = ["han", "kana", "hangul", "cyrillic", "thai"];

const TESTS: [DriftScript, RegExp][] = [
  ["han", /[\p{Script=Han}\u3000-\u303F\uFF00-\uFF64]/u],
  ["kana", /[\p{Script=Hiragana}\p{Script=Katakana}]/u],
  ["hangul", /\p{Script=Hangul}/u],
  ["cyrillic", /\p{Script=Cyrillic}/u],
  ["thai", /\p{Script=Thai}/u],
];

function scriptOf(ch: string): DriftScript | null {
  if (ch.charCodeAt(0) < 0x400) return null;
  for (const [name, re] of TESTS) if (re.test(ch)) return name;
  return null;
}

// Naming a language, its country or its writing system makes that script expected in the answer.
const HINTS: [RegExp, DriftScript[]][] = [
  [/chinese|china|mandarin|cantonese|hanzi|pinyin|taiwan|hong\s?kong|beijing|shanghai|చైన|चीन/i, ["han"]],
  [/japan|kanji|hiragana|katakana|tokyo|anime|manga|జపాన్|జపనీ|जापान/i, ["han", "kana"]],
  [/korea|hangul|seoul|k-?pop|కొరియ|कोरिया/i, ["hangul", "han"]],
  [/russia|ukrain|cyrillic|bulgaria|serbia|kazakh|mongolia|belarus|moscow|రష్య|ఉక్రెయిన్|रूस/i, ["cyrillic"]],
  [/thai|bangkok|థాయ్|थाई/i, ["thai"]],
];
// Asking about language itself (translation, scripts, spelling, native names) allows every script.
const OPEN = /translat|(?<!programming )\blanguages?\b|\bscripts?\b|alphabet|\bcharacters?\b|pronounc|\bspell|native name|original name|etymolog|bhasha|bhaasha|lipi|anuvad|అనువ|భాష|లిపి|అక్షర|अनुवाद|भाषा|लिपि/i;

/** Scripts the answer may legitimately contain, decided from user turns and supplied context only. */
export function driftAllowance(input: { userTurns: string[]; context?: string[] }): Set<DriftScript> {
  const allowed = new Set<DriftScript>();
  const turns = input.userTurns.slice(-6);
  const asked = turns.join("\n");
  if (OPEN.test(asked)) return new Set(ALL);
  for (const [re, scripts] of HINTS) if (re.test(asked)) for (const s of scripts) allowed.add(s);
  for (const text of [...turns, ...(input.context ?? [])]) {
    for (const [name, re] of TESTS) if (!allowed.has(name) && re.test(text.replace(/[\u3000-\u303F\uFF00-\uFF64]/g, ""))) allowed.add(name);
  }
  if (allowed.has("kana")) allowed.add("han");
  return allowed;
}

const OPENERS = new Set(["(", "[", '"', "'", "“", "‘", "«", "「", "『"]);
const WIDE: Record<string, string> = { "，": ", ", "。": ". ", "：": ": ", "；": "; ", "！": "!", "？": "?", "（": "(", "）": ")", "、": ", ", "　": " " };

/** Stateful filter for streamed text; every call returns the text that is safe to show so far. */
export function createScriptGuard(allowed: ReadonlySet<DriftScript>) {
  let off = allowed.size >= ALL.length;
  let fence = false, inline = false, ticks = 0;
  let lastSig = "", outLast = "", run: boolean | null = null, justDropped = false;
  let kept = 0, dropped = 0;
  return {
    push(text: string): string {
      if (off) return text;
      let out = "";
      const emit = (s: string) => { out += s; outLast = s.slice(-1); };
      for (const ch of text) {
        if (ch === "`") { ticks++; emit(ch); continue; }
        if (ticks) { if (ticks >= 3) { fence = !fence; inline = false; } else if (!fence) inline = !inline; ticks = 0; }
        if (ch === "\n") inline = false;
        if (fence || inline) { emit(ch); lastSig = ch; run = null; justDropped = false; continue; }
        const script = scriptOf(ch);
        if (script && !allowed.has(script)) {
          const keep = run ?? OPENERS.has(lastSig);
          const wide = WIDE[ch];
          if (!keep && wide) {
            // Full-width punctuation between ordinary words is still punctuation: keep its meaning.
            if (!(wide === " " && (!outLast || /\s/.test(outLast)))) emit(wide);
            lastSig = wide.trim() || lastSig;
            run = null; justDropped = wide.endsWith(" ");
            continue;
          }
          run = keep;
          if (keep) emit(ch);
          else { justDropped = true; if (/\p{L}/u.test(ch)) dropped++; }
          // The answer is mostly written in this script: not an accidental slip, so stop filtering.
          if (dropped >= 24 && dropped > kept) off = true;
          continue;
        }
        if (ch === " " || ch === "\t") {
          if (justDropped && (!outLast || /\s/.test(outLast))) continue;
          emit(ch);
          continue;
        }
        if (justDropped && /[,.;:!?)\]]/.test(ch) && outLast === " ") out = out.slice(0, -1);
        run = null; justDropped = false; lastSig = ch;
        if (/\p{L}/u.test(ch)) kept++;
        emit(ch);
      }
      return out;
    },
  };
}

/** Whole-text form of the same guard, for replies that are reviewed before being shown. */
export function stripScriptDrift(text: string, allowed: ReadonlySet<DriftScript>): string {
  const cleaned = createScriptGuard(allowed).push(text);
  // A reply that loses most of its letters was written in that script on purpose: leave it whole.
  const count = (s: string) => (s.match(/\p{L}/gu) ?? []).length;
  return count(cleaned) * 2 < count(text) ? text : cleaned;
}

/** True when a reply contains stray text in a script the conversation never called for. */
export function hasScriptDrift(text: string, allowed: ReadonlySet<DriftScript> = new Set()): boolean {
  return stripScriptDrift(text, allowed) !== text;
}

/** One-call form for replies produced outside typed chat (titles, summaries, emails, reports). */
export function keepConversationScript(reply: string, userTurns: string[], context: string[] = []): string {
  return stripScriptDrift(reply, driftAllowance({ userTurns, context }));
}
