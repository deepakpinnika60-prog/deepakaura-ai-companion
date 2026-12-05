/**
 * Concept-synchronized answer pictures (ChatGPT layout): a tiny planner call names the
 * sub-concepts the answer will cover (hero, diagrams, list items), each gets its own
 * targeted Wikipedia lead image, and every picture carries its role + concept so the
 * model places it under the matching section. One broad search gave off-section photos.
 */
import type { WebPicture } from "./chatPictures";
import { titleMatches, type ConceptPicture } from "./heroPictures";

export type VisualRole = "hero" | "diagram" | "card";
export type VisualSlot = { role: VisualRole; concept: string; query: string };

/** Reads the planner's JSON; drops anything malformed. At most 1 hero, 2 diagrams, 4 cards. */
export function parseVisualPlan(text: string): VisualSlot[] {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return [];
  let json: unknown;
  try { json = JSON.parse(m[0]); } catch { return []; }
  const o = json as { hero?: unknown; diagrams?: unknown; items?: unknown };
  const clean = (v: unknown) => (typeof v === "string" ? v.replace(/[^\p{L}\p{M}\p{N}\s'().,-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 70) : "");
  const list = (v: unknown, n: number) => (Array.isArray(v) ? v.map(clean).filter(Boolean).slice(0, n) : []);
  const slots: VisualSlot[] = [];
  const hero = clean(o.hero);
  if (hero) slots.push({ role: "hero", concept: hero, query: hero });
  for (const d of list(o.diagrams, 2)) slots.push({ role: "diagram", concept: d, query: d });
  for (const c of list(o.items, 4)) slots.push({ role: "card", concept: c, query: c });
  const seen = new Set<string>();
  return slots.filter(s => { const k = s.query.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
}

const BAD = /(logo|icon|flag_of|coat_of_arms|signature|locator|blank|commons-logo|question_book|edit-clear)/i;
export { titleMatches };

async function leadImage(slot: VisualSlot, signal?: AbortSignal): Promise<(WebPicture & { concept: ConceptPicture }) | null> {
  const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=3&gsrsearch=${encodeURIComponent(slot.query)}&prop=pageimages|description&piprop=thumbnail&pithumbsize=${slot.role === "card" ? 400 : 900}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3500);
  try {
    const res = await fetch(url, { headers: { "User-Agent": "AURA/1.0 (https://auramax.space)" }, signal: signal ? AbortSignal.any([ctrl.signal, signal]) : ctrl.signal });
    if (!res.ok) return null;
    const pages = Object.values(((await res.json()) as { query?: { pages?: Record<string, { index?: number; title?: string; description?: string; thumbnail?: { source?: string } }> } }).query?.pages ?? {})
      .sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
    // Diagrams are often SVG (served as PNG renders) — allowed here, unlike the photo gallery.
    const hit = pages.find(p => p.title && p.thumbnail?.source?.startsWith("https://") && !BAD.test(p.thumbnail.source.split("?")[0]!.split("/").pop()!) && titleMatches(slot.concept, p.title));
    if (!hit) return null;
    const tag = slot.role === "hero" ? "HERO overview" : slot.role === "diagram" ? `DIAGRAM for the section about "${slot.concept}"` : `CARD for the list item "${slot.concept}"`;
    const src = hit.thumbnail!.source!.replace(/\(/g, "%28").replace(/\)/g, "%29");
    return { url: src, description: `[${tag}] ${hit.title}${hit.description ? ` — ${hit.description}` : ""}`.slice(0, 300), concept: { role: slot.role, concept: slot.concept, url: src, caption: hit.title! } };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const PLANNER = `You plan pictures for an educational chat answer, like ChatGPT. The question may be in English, Telugu or Tanglish: always translate concepts to canonical ENGLISH Wikipedia article titles. Reply with ONLY compact JSON:
{"hero":"<main subject as an English Wikipedia article title>","diagrams":["<0-2 sub-concepts the answer will explain that a diagram/photo clarifies, as English Wikipedia titles>"],"items":["<0-4 examples/applications/places the answer will list, as English Wikipedia titles>"]}
Use exact, specific article titles (e.g. "Cloud computing", "Virtual machine", "Double-slit experiment", "Atomic orbital", "Borra Caves"). Leave arrays empty when nothing visual fits. No commentary.`;

/** Plans + fetches concept pictures in parallel. Never throws; [] when the planner is unavailable. */
export async function conceptPictures(question: string, plan: (system: string, user: string) => Promise<string>, signal?: AbortSignal): Promise<Array<WebPicture & { concept: ConceptPicture }>> {
  let slots: VisualSlot[] = [];
  try {
    const raw = await Promise.race([plan(PLANNER, question.slice(0, 400)), new Promise<string>(r => setTimeout(() => r(""), 4000))]);
    slots = parseVisualPlan(raw);
  } catch { return []; }
  if (!slots.length) return [];
  const found = await Promise.all(slots.map(s => leadImage(s, signal)));
  const out: Array<WebPicture & { concept: ConceptPicture }> = [];
  for (const p of found) if (p && !out.some(o => o.url === p.url)) out.push(p);
  return out;
}
