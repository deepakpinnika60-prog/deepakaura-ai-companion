import { evaluate } from "mathjs";
// AURA Local Brain: answers common questions instantly without any AI provider.
// Returns null when the question needs a real model.

const isTelugu = (s: string) => /[\u0C00-\u0C7F]/.test(s) || /\b(nuvvu|enti|eanti|ela|cheppu|evaru|ninnu|unnav|chey)\b/i.test(s);

function istNow() {
  return new Date(Date.now() + 5.5 * 3600 * 1000);
}

export function safeMath(expr: string): number | null {
  const e = expr.replace(/\s+/g, "").replace(/x|×/gi, "*").replace(/÷/g, "/");
  if (!/^[\d+\-*/().%^]+$/.test(e) || !/\d/.test(e) || !/\d[+\-*/%^]/.test(e)) return null;
  try {
    const result: unknown = evaluate(e);
    return typeof result === "number" && Number.isFinite(result) ? Math.round(result * 1e10) / 1e10 : null;
  } catch { return null; }
}

export function localAnswer(raw: string): string | null {
  const q = raw.trim();
  if (!q || q.length > 160) return null;
  const s = q.toLowerCase().replace(/[?!.]+$/, "").replace(/\b(bro|ra|anna|please|pls|right now|in india|currently)\b/g, " ").replace(/\s+/g, " ").trim();
  const te = isTelugu(q);

  // Conversation (greetings, feelings, identity) always goes to the model so replies stay human.

  // Time / date
  if (/^(what('s| is) the )?time( now)?$|time enta|టైమ్ ఎంత|samayam/.test(s)) {
    const t = istNow().toISOString().slice(11, 16);
    return te ? `ఇప్పుడు సమయం ${t} (IST).` : `It's ${t} IST.`;
  }
  if (/^(what('s| is) )?(today'?s )?date( today)?$|date enta|తేదీ|ఈ రోజు డేట్/.test(s)) {
    const d = istNow().toISOString().slice(0, 10);
    return te ? `ఈ రోజు తేదీ ${d}.` : `Today's date is ${d}.`;
  }

  // Math
  const m = s.replace(/^(what is|what's|calculate|solve|enta|ఎంత)\s*/, "").replace(/\s*(enta|ఎంత|=)$/, "");
  const sq = m.match(/^(?:square root of|sqrt)\s*\(?(\d+(?:\.\d+)?)\)?$/);
  if (sq) return `√${sq[1]} = ${Math.round(Math.sqrt(+sq[1]) * 1e6) / 1e6}`;
  const pc = m.match(/^(\d+(?:\.\d+)?)\s*% of\s*(\d+(?:\.\d+)?)$/);
  if (pc) return `${pc[1]}% of ${pc[2]} = ${Math.round(+pc[1] * +pc[2]) / 100}`;
  const v = safeMath(m);
  if (v !== null) return `${m.replace(/\s+/g, " ")} = ${v}`;

  // Unit conversion
  const c = m.match(/^(-?\d+(?:\.\d+)?)\s*(c|celsius|f|fahrenheit|km|mi|miles|kg|lb|lbs)\s+(?:to|in)\s+(c|celsius|f|fahrenheit|km|mi|miles|kg|lb|lbs)$/);
  if (c) {
    const n = +c[1], a = c[2][0], b = c[3][0];
    const r =
      a === "c" && b === "f" ? n * 9 / 5 + 32 :
      a === "f" && b === "c" ? (n - 32) * 5 / 9 :
      a === "k" && b === "m" ? n * 0.621371 :
      a === "m" && b === "k" ? n / 0.621371 :
      a === "k" && b === "l" ? n * 2.20462 :
      a === "l" && b === "k" ? n / 2.20462 : null;
    if (r !== null) return `${n} ${c[2]} = ${Math.round(r * 100) / 100} ${c[3]}`;
  }
  return null;
}
