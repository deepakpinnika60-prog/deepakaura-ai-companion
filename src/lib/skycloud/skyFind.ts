/**
 * Finds the control the model means from a few words ("Send", "Search button", "first chat", "last file").
 * The model describes; the app looks the thing up in the list Windows gave, counts places itself and
 * says when the words fit more than one thing, instead of the model judging a spot from a small picture.
 * Pure: no screen, no network.
 */
import type { SkyControl } from "./skyMarks";

/** Words of place. -1 is the last one. */
const ORDINALS: Record<string, number> = {
  first: 1, "1st": 1, top: 1, second: 2, "2nd": 2, third: 3, "3rd": 3, fourth: 4, "4th": 4, fifth: 5, "5th": 5,
  sixth: 6, "6th": 6, seventh: 7, "7th": 7, eighth: 8, "8th": 8, ninth: 9, "9th": 9, tenth: 10, "10th": 10, last: -1, bottom: -1,
  // The same words as people here say them, in case the model passes them on untranslated.
  modati: 1, modhati: 1, "మొదటి": 1, rendo: 2, rendava: 2, "రెండో": 2, "రెండవ": 2, mudo: 3, moodo: 3, "మూడో": 3, "మూడవ": 3, nalugo: 4, "నాలుగో": 4, aido: 5, "ఐదో": 5, chivari: -1, "చివరి": -1,
  pehla: 1, pehli: 1, "पहला": 1, "पहली": 1, doosra: 2, dusra: 2, doosri: 2, "दूसरा": 2, "दूसरी": 2, teesra: 3, tisra: 3, "तीसरा": 3, chautha: 4, "चौथा": 4, aakhri: -1, akhri: -1, "आखिरी": -1,
};
/** Words that name a kind of thing rather than one thing: the kind as the controls list writes it. */
const KIND_WORDS: Record<string, string> = {
  button: "button", icon: "button",
  box: "box", field: "box", input: "box", textbox: "box", searchbox: "box", bar: "box",
  link: "link", tab: "tab", menu: "menu", option: "menu",
  checkbox: "check", toggle: "check", switch: "check", radio: "check",
  item: "item", row: "item", entry: "item", chat: "item", conversation: "item", contact: "item", thread: "item", result: "item",
  file: "item", folder: "item", email: "item", mail: "item", message: "item", song: "item", track: "item", video: "item", suggestion: "item", note: "item",
  // Words and pictures on a page that are not controls to Windows but are still pressed (a "Remove" written as plain words).
  text: "text", label: "text", word: "text", image: "image",
};
const STOP = new Set(["the", "a", "an", "on", "in", "of", "to", "at", "for", "please", "that", "this", "it", "one", "element", "named", "called", "labeled", "labelled", "with", "list", "page", "screen", "window", "click", "open", "press", "tap", "select", "from"]);
const PRESSABLE = new Set(["button", "item", "box", "menu", "tab", "link", "check"]);

/** Lower-case words; an English plural counts as its singular. */
export function findWords(text: string): string[] {
  return (text.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).map((w) => (/^[a-z]{4,}s$/.test(w) && !w.endsWith("ss") ? w.slice(0, -1) : w));
}

type Scored = { c: SkyControl; s: number; fit: number };
const alike = (x: string, w: string) => x === w || (x.length > 2 && w.length > 1 && (x.startsWith(w) || w.startsWith(x)));
/** How many of the words are in the name, and how much of the name the words cover: "Search" is all of "Search" and little of "Search or start a new chat". */
function cover(content: string[], name: string[]): { s: number; fit: number } {
  if (!content.length || !name.length) return { s: 0, fit: 0 };
  return { s: content.filter((w) => name.some((x) => alike(x, w))).length / content.length, fit: name.filter((x) => content.some((w) => alike(x, w))).length / name.length };
}
function score(content: string[], kind: string | undefined, c: SkyControl): Scored {
  let s = 0, fit = 0;
  if (!content.length) s = kind ? 0.6 : 0;
  else ({ s, fit } = cover(content, findWords(c.name)));
  // Every word has to be in the name: a name that holds only some of them is a different thing ("delete wireless mouse" is not the link "Wireless mouse").
  if (content.length && s < 1) s = 0;
  if (kind) s = c.kind === kind ? s + 0.3 : s * 0.5;
  if (!PRESSABLE.has(c.kind)) s *= 0.6;
  return { c, s: Math.min(1, s), fit };
}

const BAND = 0.012;
/** Kinds that are words or pictures in their own right: one of these can be the label of another beside it. */
const LABELS = new Set(["text", "link", "image"]);
const keyOf = (c: SkyControl) => `${c.kind}|${c.name.toLowerCase()}`;

/**
 * Which of several like-named things a label belongs with. On a screen a thing belongs to what comes before
 * it: a product's Delete sits under the product's name, a chat's More options is on the chat's own row. So a
 * label's thing is the nearest one on its line or below it, counting distance down far more than across.
 */
export function ownerOf(label: { x: number; y: number }, members: SkyControl[], reach = 0.5): SkyControl | undefined {
  let best: SkyControl | undefined, cost = reach;
  for (const m of members) {
    if (m.y < label.y - BAND) continue;
    const c = Math.abs(m.y - label.y) + Math.abs(m.x - label.x) * 0.35;
    if (c < cost) { best = m; cost = c; }
  }
  return best;
}

/** How far apart repeats are down the screen: a label further up than that belongs to something else. */
function reachOf(members: SkyControl[]): number {
  const ys = [...new Set(members.map((m) => Math.round(m.y / BAND)))].sort((a, b) => a - b).map((v) => v * BAND);
  const gaps = ys.slice(1).map((y, i) => y - (ys[i] ?? y)).sort((a, b) => a - b);
  return gaps.length ? Math.min(0.3, (gaps[Math.floor(gaps.length / 2)] ?? 0.3) * 1.15) : 0.3;
}

/**
 * Things that share a name and kind (a Delete beside every product, a Join beside every meeting, boxes with
 * no name) are told apart by what each sits with: the nearest label that is its own, and the longest one
 * when that says more. Written onto each control as `with`.
 */
export function labelRepeats(rows: SkyControl[]): void {
  const groups = new Map<string, SkyControl[]>();
  for (const r of rows) { const k = keyOf(r), g = groups.get(k); if (g) g.push(r); else groups.set(k, [r]); }
  const labels = rows.filter((r) => r.name.length >= 3 && groups.get(keyOf(r))?.length === 1);
  for (const members of groups.values()) {
    if (members.length < 2 || members.length > 40) continue;
    const reach = reachOf(members);
    const mine = new Map<SkyControl, { l: SkyControl; cost: number }[]>();
    const kind = members[0]?.kind;
    for (const l of labels) {
      // Another thing of the same kind is a neighbour in the same list, not a label: the chat above is not what this chat is called.
      if (l.kind === kind && !LABELS.has(l.kind)) continue;
      const owner = ownerOf(l, members);
      if (!owner || owner.y - l.y > reach) continue;
      const cost = Math.abs(owner.y - l.y) + Math.abs(owner.x - l.x) * 0.35, list = mine.get(owner);
      if (list) list.push({ l, cost }); else mine.set(owner, [{ l, cost }]);
    }
    for (const m of members) {
      const list = (mine.get(m) ?? []).sort((a, b) => a.cost - b.cost), near = list[0]?.l;
      if (!near) continue;
      const long = [...list].sort((a, b) => b.l.name.length - a.l.name.length || a.cost - b.cost)[0]?.l;
      m.with = long && long !== near && long.name.length >= near.name.length + 6 ? [long.name, near.name] : [near.name];
    }
  }
}

/** The one of several like-named things that sits with what these words name, when the words settle it. */
function relate(members: SkyControl[], words: string[], controls: SkyControl[]): { found: SkyControl; by: SkyControl } | undefined {
  if (!words.length || !members.length) return undefined;
  const own = new Set(members);
  const rated = controls.filter((c) => !own.has(c) && c.name).map((c) => ({ c, ...cover(words, findWords(c.name)) })).filter((x) => x.s >= 0.5);
  if (!rated.length) return undefined;
  const top = Math.max(...rated.map((x) => x.s)), reach = reachOf(members);
  const pick = (list: typeof rated) => {
    const owners = new Map<SkyControl, SkyControl>();
    for (const x of list) { const o = ownerOf(x.c, members); if (o && o.y - x.c.y <= reach && !owners.has(o)) owners.set(o, x.c); }
    const only = owners.size === 1 ? [...owners.entries()][0] : undefined;
    return only ? { found: only[0], by: only[1] } : undefined;
  };
  const best = rated.filter((x) => x.s >= top - 0.01);
  // Several labels fit: they settle it only when they all sit with the same thing, or one of them is named in full.
  return pick(best) ?? pick(best.filter((x) => x.fit === 1));
}
/**
 * Things of one kind in the order a person counts them. One list is counted top to bottom; a grid row by
 * row; when there are several separate lists side by side (chats on the left, messages on the right), the
 * one nearest to where the model pointed is counted, else the longest.
 */
export function countingOrder(group: SkyControl[], near?: { x: number; y: number }): { order: SkyControl[]; lists: number } {
  const cols: SkyControl[][] = [];
  for (const c of [...group].sort((a, b) => a.x - b.x)) {
    // Things in one list sit close together across the screen (a chat's bubbles lean left and right); another list is a clear gap away.
    const col = cols[cols.length - 1], prev = col?.[col.length - 1];
    if (col && prev && c.x - prev.x <= 0.08) col.push(c); else cols.push([c]);
  }
  const rows = (list: SkyControl[]) => [...list].sort((a, b) => Math.round(a.y / BAND) - Math.round(b.y / BAND) || a.x - b.x);
  if (cols.length < 2 || cols.every((c) => c.length === 1)) return { order: rows(group), lists: 1 };
  const [big, next] = [...cols].sort((a, b) => b.length - a.length);
  const lined = next && big ? next.filter((b) => big.some((a) => Math.abs(a.y - b.y) <= BAND)).length : 0;
  if (next && next.length >= 2 && lined / next.length >= 0.6) return { order: rows(group), lists: 1 };
  const x = (col: SkyControl[]) => col[0]?.x ?? 0;
  const pick = near ? [...cols].sort((a, b) => Math.abs(x(a) - near.x) - Math.abs(x(b) - near.x))[0] : [...cols].sort((a, b) => b.length - a.length || x(a) - x(b))[0];
  return { order: [...(pick ?? [])].sort((a, b) => a.y - b.y), lists: cols.length };
}

export type SkyFound = { found: SkyControl; score: number; /** Its place when it was chosen by counting (1 = first). */ nth?: number; of?: number; lists?: number; /** The label it was told apart by, when several things shared its name. */ by?: string };
export type SkyFind = SkyFound | { ambiguous: SkyControl[] } | null;

/**
 * The control these words mean, the few they could equally mean, or null when nothing on the screen fits.
 * `near` is where the model pointed, if it did; `kinds` limits the search (typing only goes into boxes);
 * `by` names what the thing sits with ("Delete" by "blue shirt"), for a name that is on the screen several times.
 * Words left over after the thing's own name are read the same way: "delete blue shirt" is the Delete of the blue shirt.
 */
export function findControl(target: string, controls: SkyControl[], o: { near?: { x: number; y: number }; kinds?: readonly string[]; by?: string } = {}): SkyFind {
  const toks = findWords(target);
  const pool = o.kinds ? controls.filter((c) => o.kinds!.includes(c.kind)) : controls;
  if (!toks.length || !pool.length) return null;
  const ordinalWord = toks.find((t) => ORDINALS[t] !== undefined);
  const plain = toks.filter((t) => !STOP.has(t));
  // "First name" and "Last name" are names, not places: words that are all in one control's name are read as its name.
  const literal = ordinalWord && pool.some((c) => { const n = findWords(c.name); return plain.every((w) => n.includes(w)); });
  const ordinal = ordinalWord && !literal ? ORDINALS[ordinalWord] : undefined;
  // The last kind word is the kind ("message box" is a box); "menu item" and "list row" take the kind before the plain word.
  let kindAt = -1;
  toks.forEach((t, i) => { if (KIND_WORDS[t]) kindAt = i; });
  const before = kindAt > 0 && KIND_WORDS[toks[kindAt] ?? ""] === "item" && KIND_WORDS[toks[kindAt - 1] ?? ""] ? kindAt - 1 : -1;
  const kind = kindAt >= 0 ? KIND_WORDS[toks[before >= 0 ? before : kindAt] ?? ""] : undefined;
  const words = (asKind: boolean) => toks.filter((t, i) => !STOP.has(t) && !(asKind && (i === kindAt || i === before)) && (literal || ORDINALS[t] === undefined));
  const rate = (asKind: boolean) => pool.map((c) => score(words(asKind), asKind ? kind : undefined, c)).filter((x) => x.s > 0);
  let scored = rate(true), content = words(true);
  // A word like "message" or "file" names a kind of thing, but it may simply be in the name ("Type a message"):
  // when nothing of that kind fits and no place is being counted, it is read as a plain word.
  if (kind && ordinal === undefined && !scored.some((x) => x.s >= 0.5)) { scored = rate(false); content = words(false); }
  const byWords = o.by ? findWords(o.by).filter((t) => !STOP.has(t)) : [];
  const best = scored.length ? Math.max(...scored.map((x) => x.s)) : 0;
  // No one name holds all the words. Then part of them may be a thing's whole name and the rest what it sits
  // with: "remove wireless mouse" is the Remove that belongs to the wireless mouse, "the box" by "Phone" the
  // nameless box beside the word Phone. Left-over words only settle between things that share a name.
  const split = (): SkyFound | null => {
    const groups = new Map<string, { n: string[]; members: SkyControl[] }>();
    for (const c of pool) {
      const n = findWords(c.name).filter((w) => !STOP.has(w));
      if (n.length ? !n.every((w) => content.includes(w)) : !(kind && c.kind === kind)) continue;
      const g = groups.get(keyOf(c));
      if (g) g.members.push(c); else groups.set(keyOf(c), { n, members: [c] });
    }
    const order = [...groups.values()].filter((g) => byWords.length || g.members.length > 1).sort((x, y) => y.n.length - x.n.length || y.members.length - x.members.length);
    for (const g of order) {
      const rel = relate(g.members, byWords.length ? byWords : content.filter((w) => !g.n.includes(w)), controls);
      if (rel) return { found: rel.found, score: Math.max(0.5, best), by: rel.by.name };
    }
    return null;
  };
  if (ordinal === undefined && best < 0.999) { const rel = split(); if (rel) return rel; }
  if (best < 0.5) return null;
  const dist = (c: SkyControl) => (o.near ? Math.hypot(c.x - o.near.x, c.y - o.near.y) : 0);
  if (ordinal === undefined) {
    // Equal matches: what sits in an open menu or popup wins (it is on top), then the name the words cover best, then the nearer, then the higher.
    const order = [...scored].sort((a, b) => b.s - a.s || Number(!!b.c.top) - Number(!!a.c.top) || b.fit - a.fit || dist(a.c) - dist(b.c) || a.c.y - b.c.y || a.c.x - b.c.x);
    const first = order[0]!;
    // A name the words say in full stands out from longer names that merely contain them; otherwise equal matches are equals.
    const same = order.filter((x) => x.s >= first.s - 0.01 && !!x.c.top === !!first.c.top && (first.fit < 1 || x.fit === 1));
    // Words that fit several things equally, with nothing saying where: that is a question, not a guess.
    if (same.length > 1) {
      // What tells them apart: the label given in `by`, or the words left over after the name itself.
      const named = findWords(first.c.name);
      const rel = relate(same.map((x) => x.c), byWords.length ? byWords : content.filter((w) => !named.some((x) => alike(x, w))), controls);
      if (rel) return { found: rel.found, score: first.s, by: rel.by.name };
      if (!o.near) return { ambiguous: same.slice(0, 6).map((x) => x.c) };
    }
    return { found: first.c, score: first.s };
  }
  // Counting: among the good matches, the commonest kind (rows of results rather than the heading that also says "results").
  const group = scored.filter((x) => x.s >= best - 0.15);
  const counts = new Map<string, number>();
  for (const x of group) counts.set(x.c.kind, (counts.get(x.c.kind) ?? 0) + 1);
  const role = [...counts.keys()].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || Number(PRESSABLE.has(b)) - Number(PRESSABLE.has(a)))[0];
  const members = group.filter((x) => x.c.kind === role).map((x) => x.c);
  const top = members.filter((c) => c.top);
  const { order, lists } = countingOrder(top.length ? top : members, o.near);
  const i = ordinal === -1 ? order.length - 1 : ordinal - 1;
  const found = order[i];
  return found ? { found, score: best, nth: i + 1, of: order.length, lists } : null;
}

const NTH = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
/** What was chosen, in words for the model. */
export function describeFound(f: SkyFound, id: number): string {
  const what = `${id} "${f.found.name}"${f.found.kind ? ` ${f.found.kind}` : ""}`;
  if (f.nth === undefined) return `${what}${f.found.top ? ", in the open menu" : ""}${f.by ? `: the one that sits with "${f.by}"` : ""}`;
  const place = f.nth === f.of && f.nth > 1 ? "last" : NTH[f.nth] ?? `number ${f.nth}`;
  return `${what}: the ${place} of ${f.of} ${f.found.kind || "control"}s${(f.lists ?? 1) > 1 ? ` in one of ${f.lists} lists on the screen (give x and y near the other list to count there)` : ""}`;
}

/** One control as the model is shown it: number, name, kind, place, and what it sits with when its name is repeated. */
export function describeControl(c: SkyControl): string {
  return `${c.id} "${c.name}"${c.kind ? ` ${c.kind}` : ""} ${Math.round(c.x * 1000)},${Math.round(c.y * 1000)}${c.top ? " (in open menu)" : ""}${c.with?.length ? ` (with ${c.with.map((w) => `"${w}"`).join(", ")})` : ""}`;
}
