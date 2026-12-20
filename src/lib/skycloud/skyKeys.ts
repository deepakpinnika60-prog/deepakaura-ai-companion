/**
 * Key presses as Sky Cloud writes them down. A model says "ctrl+c", "Enter", "alt+f4" or "win+d" as
 * readily as the SendKeys form (^c {ENTER} %{F4}); both become one written form here, before the
 * safety rules read the keys. The written form is SendKeys' own, plus # for the Windows key.
 * desktop/sky-keys.cjs keeps the same rules for the app itself, and a test compares the two.
 */
const MODS: Record<string, string> = { ctrl: "^", control: "^", ctl: "^", alt: "%", option: "%", shift: "+", win: "#", windows: "#", meta: "#", cmd: "#", command: "#", super: "#" };
const NAMES: Record<string, string> = {
  enter: "ENTER", return: "ENTER", esc: "ESC", escape: "ESC", tab: "TAB", space: "SPACE", spacebar: "SPACE",
  backspace: "BACKSPACE", bksp: "BACKSPACE", bs: "BACKSPACE", delete: "DELETE", del: "DELETE", insert: "INSERT", ins: "INSERT",
  home: "HOME", end: "END", pageup: "PGUP", pgup: "PGUP", pagedown: "PGDN", pgdn: "PGDN",
  up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", uparrow: "UP", downarrow: "DOWN", leftarrow: "LEFT", rightarrow: "RIGHT",
  arrowup: "UP", arrowdown: "DOWN", arrowleft: "LEFT", arrowright: "RIGHT",
  capslock: "CAPSLOCK", printscreen: "PRTSC", prtsc: "PRTSC", prtscn: "PRTSC", menu: "APPS", apps: "APPS",
  plus: "+", minus: "-", equals: "=", comma: ",", period: ".", dot: ".", slash: "/", backslash: "\\", semicolon: ";", tilde: "~",
};
const BRACE_ALIAS: Record<string, string> = { RETURN: "ENTER", ESCAPE: "ESC", PAGEUP: "PGUP", PAGEDOWN: "PGDN", DEL: "DELETE", BS: "BACKSPACE", BKSP: "BACKSPACE", INS: "INSERT", WIN: "LWIN", WINDOWS: "LWIN", SPACEBAR: "SPACE" };
const SPECIAL = "+^%~(){}[]";

/** {enter} → {ENTER}, {escape} → {ESC}; a repeat count ({TAB 3}) is kept. */
function braces(token: string): string {
  return token.replace(/\{([^{}]+)\}/g, (whole: string, inner: string) => {
    const m = /^(.+?)(?: (\d{1,2}))?$/.exec(inner.trim());
    if (!m) return whole;
    const key = m[1] ?? "";
    if (key.length === 1) return whole;
    const name = key.toUpperCase().replace(/\s+/g, "");
    return `{${BRACE_ALIAS[name] ?? name}${m[2] ? ` ${m[2]}` : ""}}`;
  });
}
/** One key by its everyday name, as written, or "" when it is not a key name. */
function keyName(word: string, alone: boolean): string {
  const w = word.toLowerCase();
  if (/^f([1-9]|1\d|2[0-4])$/.test(w)) return `{${w.toUpperCase()}}`;
  if (Object.prototype.hasOwnProperty.call(NAMES, w)) { const n = NAMES[w] ?? ""; return n.length === 1 ? (SPECIAL.includes(n) ? `{${n}}` : n) : `{${n}}`; }
  // A single character is a key only inside a chord ("ctrl+c"); alone it is just text.
  if (!alone && [...word].length === 1) return SPECIAL.includes(word) ? `{${word}}` : /[A-Z]/.test(word) ? word.toLowerCase() : word;
  return "";
}
/** "ctrl+shift+t" → "^+t"; "" when the token is not a chord of known keys. */
function chord(token: string): string {
  // "ctrl-c" is a chord too, when everything before the hyphens is a modifier.
  let parts = token.split("+");
  if (parts.length === 1 && token.includes("-")) { const p = token.split("-"); if (p.length > 1 && p.slice(0, -1).every((m) => MODS[m.toLowerCase()])) parts = p; }
  // "ctrl++" asks for the plus key.
  if (parts.length > 2 && parts[parts.length - 1] === "" && parts[parts.length - 2] === "") parts = [...parts.slice(0, -2), "+"];
  if (parts.some((p) => p === "")) return "";
  const key = parts[parts.length - 1] ?? "", mods = parts.slice(0, -1);
  let out = "";
  for (const m of mods) { const s = MODS[m.toLowerCase()]; if (!s) return ""; if (!out.includes(s)) out += s; }
  // The Windows key by itself opens the Start menu.
  if (!mods.length && MODS[key.toLowerCase()] === "#") return "^{ESC}";
  const k = keyName(key, mods.length === 0);
  return k ? out + k : "";
}

/** Keys in any of the ways they get written, as one written form. Text that is not key names comes back as it was. */
export function canonKeys(raw: unknown): string {
  const s = String(raw == null ? "" : raw).split("").map((ch) => (ch < " " ? " " : ch)).join("").trim();
  if (!s) return "";
  // "Ctrl + C" and "ctrl c" are one chord, not two; "page down" and "down arrow" are one key.
  const joined = s.replace(/\bpage\s+(up|down)\b/gi, "page$1").replace(/\barrow\s+(up|down|left|right)\b/gi, "$1").replace(/\b(up|down|left|right)\s+arrow\b/gi, "$1")
    .replace(/\bback\s+space\b/gi, "backspace").replace(/\bcaps\s+lock\b/gi, "capslock").replace(/\bprint\s+screen\b/gi, "printscreen").replace(/\s*\+\s*(?=\S)/g, (m: string, at: number) => (/[\^%#{]/.test(s[at - 1] || "") ? m : "+")).replace(/\b(ctrl|control|ctl|alt|option|shift|win|windows|meta|cmd|command|super)\s+(?=\S)/gi, "$1+");
  const tokens = joined.split(/[\s,]+/).filter(Boolean);
  const out: string[] = [];
  let named = false;
  for (const t of tokens) {
    const c = chord(t);
    if (c) { named = true; out.push(c); continue; }
    // Already in the written form: {ENTER}, ^c, %{F4}, +{TAB}, #d, ~.
    if (/\{[^{}]+\}/.test(t) || /^[\^%#][\^%+#]*\S/.test(t) || /^\+[\^%+#]*(\{|\S$)/.test(t) || t === "~") { out.push(braces(t)); continue; }
    return braces(s);
  }
  return named ? out.join("") : braces(s);
}
