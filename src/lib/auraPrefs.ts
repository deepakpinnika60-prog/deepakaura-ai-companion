// User preferences behind the ChatGPT-style Settings screen.
// Stored in localStorage so they apply instantly, on this device, for guests and members.

export const BASE_STYLES = [
  { id: "Default", hint: "Preset style and tone" },
  { id: "Professional", hint: "Polished and precise" },
  { id: "Friendly", hint: "Warm and chatty" },
  { id: "Candid", hint: "Direct and encouraging" },
  { id: "Quirky", hint: "Playful and imaginative" },
  { id: "Efficient", hint: "Concise and plain" },
  { id: "Nerdy", hint: "Exploratory and enthusiastic" },
  { id: "Cynical", hint: "Critical and sarcastic" },
] as const;
export type BaseStyle = (typeof BASE_STYLES)[number]["id"];

export type Level = "more" | "default" | "less";
export const CHARACTERISTICS = [
  { key: "warm", label: "Warm" },
  { key: "enthusiastic", label: "Enthusiastic" },
  { key: "headers", label: "Headers & Lists" },
  { key: "emoji", label: "Emoji" },
] as const;
export type CharKey = (typeof CHARACTERISTICS)[number]["key"];

export type Appearance = "system" | "dark" | "light";
export type PluginPermission = "ask" | "low";

export const ACCENTS = [
  { id: "default", label: "Default", color: "oklch(0.7 0.14 45)" },
  { id: "blue", label: "Blue", color: "oklch(0.66 0.16 250)" },
  { id: "green", label: "Green", color: "oklch(0.7 0.16 150)" },
  { id: "yellow", label: "Yellow", color: "oklch(0.82 0.15 90)" },
  { id: "pink", label: "Pink", color: "oklch(0.72 0.17 355)" },
  { id: "purple", label: "Purple", color: "oklch(0.66 0.17 300)" },
] as const;
export type AccentId = (typeof ACCENTS)[number]["id"];

export const LANGUAGES = [
  { id: "auto", label: "Auto-detect" },
  { id: "English", label: "English" },
  { id: "Telugu", label: "Telugu" },
  { id: "Tanglish", label: "Tanglish" },
  { id: "Hindi", label: "Hindi" },
  { id: "Tamil", label: "Tamil" },
  { id: "Kannada", label: "Kannada" },
] as const;
export type LanguageId = (typeof LANGUAGES)[number]["id"];

export type AuraPrefs = {
  enabled: boolean;
  baseStyle: BaseStyle;
  traits: Record<CharKey, Level>;
  instructions: string;
  nickname: string;
  occupation: string;
  about: string;
  memory: boolean;
  haptics: boolean;
  breakReminders: boolean;
  taskAlerts: boolean;
  appearance: Appearance;
  accent: AccentId;
  language: LanguageId;
  visualAnswers: Level;
  fastAnswers: boolean;
  homeSuggestions: boolean;
  webSearch: boolean;
  librarySearch: boolean;
  pluginPermission: PluginPermission;
};

export const DEFAULT_PREFS: AuraPrefs = {
  enabled: true,
  baseStyle: "Default",
  traits: { warm: "default", enthusiastic: "default", headers: "default", emoji: "default" },
  instructions: "",
  nickname: "",
  occupation: "",
  about: "",
  memory: true,
  haptics: true,
  breakReminders: false,
  taskAlerts: true,
  appearance: "dark",
  accent: "default",
  language: "auto",
  visualAnswers: "default",
  fastAnswers: true,
  homeSuggestions: true,
  webSearch: true,
  librarySearch: true,
  pluginPermission: "low",
};

export const PREFS_EVENT = "aura-prefs";

const KEY = "aura.prefs";

export function loadPrefs(): AuraPrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}") as Partial<AuraPrefs>;
    // Carry over the older "About you" text saved before this screen existed.
    if (raw.about === undefined) raw.about = localStorage.getItem("aura.ci.about") || "";
    // Keep the theme people already picked before Appearance moved here.
    if (raw.appearance === undefined) raw.appearance = localStorage.getItem("jarvis.theme") === "light" ? "light" : "dark";
    return { ...DEFAULT_PREFS, ...raw, traits: { ...DEFAULT_PREFS.traits, ...(raw.traits ?? {}) } };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(p: AuraPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
    localStorage.setItem("aura.customInstructions", buildCustomInstructions(p));
    window.dispatchEvent(new CustomEvent(PREFS_EVENT));
  } catch { /* noop */ }
}

const TRAIT_TEXT: Record<CharKey, { more: string; less: string }> = {
  warm: { more: "Be extra warm and caring.", less: "Keep a neutral, less emotional tone." },
  enthusiastic: { more: "Be enthusiastic and energetic.", less: "Stay calm and understated." },
  headers: { more: "Use headers and bullet lists often.", less: "Prefer flowing paragraphs over headers and lists." },
  emoji: { more: "Use emoji freely.", less: "Do not use emoji." },
};

/** Turns preferences into the instruction block sent with every chat request. */
export function buildCustomInstructions(p: AuraPrefs): string {
  const out: string[] = [];
  // General settings apply even when Personalization is switched off.
  if (p.language === "Tanglish") out.push("Always reply in Tanglish (Telugu written in English letters).");
  else if (p.language !== "auto") out.push(`Always reply in ${p.language}, whatever language the user writes in.`);
  if (p.visualAnswers === "more") out.push("Use visuals often: tables, diagrams, charts and interactive visuals whenever they help.");
  if (p.visualAnswers === "less") out.push("Avoid tables, diagrams and interactive visuals unless the user asks; answer in plain text.");
  if (!p.fastAnswers) out.push("Think carefully and give complete, detailed answers, even to simple questions.");
  if (!p.enabled) return out.join("\n");
  if (p.baseStyle !== "Default") {
    const hint = BASE_STYLES.find((s) => s.id === p.baseStyle)?.hint ?? "";
    out.push(`Base style and tone: ${p.baseStyle} (${hint.toLowerCase()}).`);
  }
  for (const c of CHARACTERISTICS) {
    const lvl = p.traits[c.key];
    if (lvl !== "default") out.push(TRAIT_TEXT[c.key][lvl]);
  }
  if (p.nickname.trim()) out.push(`Call the user "${p.nickname.trim().slice(0, 40)}".`);
  if (p.occupation.trim()) out.push(`User's occupation: ${p.occupation.trim().slice(0, 120)}.`);
  if (p.about.trim()) out.push(`About the user: ${p.about.trim().slice(0, 1500)}`);
  if (p.instructions.trim()) out.push(`Custom instructions: ${p.instructions.trim().slice(0, 1500)}`);
  return out.join("\n");
}

export const memoryEnabled = () => loadPrefs().memory;
export const hapticsEnabled = () => loadPrefs().haptics;
export const webSearchEnabled = () => loadPrefs().webSearch;
export const librarySearchEnabled = () => loadPrefs().librarySearch;

/** Resolves "system" to the device's current light/dark setting. */
export function resolveTheme(a: Appearance): "dark" | "light" {
  if (a !== "system") return a;
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

/** Paints the chosen accent color over buttons, links and highlights. */
export function applyAccent(id: AccentId) {
  if (typeof document === "undefined") return;
  const root = document.documentElement.style;
  const vars = ["--primary", "--ring", "--jarvis-cyan", "--aura-lav"];
  const c = ACCENTS.find((a) => a.id === id);
  if (!c || id === "default") return vars.forEach((v) => root.removeProperty(v));
  vars.forEach((v) => root.setProperty(v, c.color));
}
