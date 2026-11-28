// WhatsApp-style chat wallpapers, saved on this device.
// The wallpaper only shows once a conversation has started (home screen stays plain).
const svg = (w: number, h: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'>${body}</svg>`)}")`;

const DOODLE = svg(120, 120, `<g fill='none' stroke='#fff' stroke-opacity='.08' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'>
<path d='M10 14h22a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H20l-6 5v-5h-4a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4z'/>
<path d='M70 10l16 6-16 6 4-6z'/><path d='M96 40c0-5 8-5 8 0 0 5-8 9-8 9s-8-4-8-9c0-5 8-5 8 0z'/>
<path d='M18 70v-14l12-3v14'/><circle cx='15' cy='70' r='3'/><circle cx='27' cy='67' r='3'/>
<path d='M60 60h14v10a7 7 0 0 1-14 0zM74 63h3a3 3 0 0 1 0 6h-3'/>
<path d='M100 86l2 5 5 .5-4 3.5 1 5-4-2.5-4 2.5 1-5-4-3.5 5-.5z'/>
<circle cx='40' cy='100' r='8'/><path d='M36 98h.1M44 98h.1M36 103q4 3 8 0'/>
<path d='M76 104a8 8 0 1 0 8-8'/><path d='M50 30l4 4M54 30l-4 4'/></g>`);

const DUNES = svg(200, 60, `<g fill='none' stroke='#e0915a' stroke-opacity='.13' stroke-width='1.2'>
<path d='M0 20q50-18 100 0t100 0'/><path d='M0 40q50-18 100 0t100 0'/><path d='M0 60q50-18 100 0t100 0'/></g>`);

const STARS = svg(180, 180, `<g fill='#fff'><circle cx='20' cy='30' r='1' opacity='.7'/><circle cx='90' cy='15' r='.7' opacity='.5'/>
<circle cx='150' cy='60' r='1.3' opacity='.8'/><circle cx='60' cy='110' r='.8' opacity='.6'/><circle cx='130' cy='140' r='1' opacity='.5'/>
<circle cx='30' cy='160' r='.6' opacity='.6'/><circle cx='170' cy='170' r='.8' opacity='.4'/><circle cx='100' cy='80' r='.5' opacity='.7'/></g>`);

const CIRCUIT = svg(80, 80, `<g fill='none' stroke='#35e0d0' stroke-opacity='.12' stroke-width='1'>
<path d='M0 20h30l10 10v50M80 50H55l-8-8V0'/><circle cx='40' cy='30' r='2.5'/><circle cx='47' cy='42' r='2.5'/></g>`);

const RAIN = svg(60, 120, `<g stroke-linecap='round' stroke-width='1'><path d='M10 0v26' stroke='#ff4fa3' stroke-opacity='.18'/>
<path d='M32 50v34' stroke='#5ab8ff' stroke-opacity='.16'/><path d='M50 10v18' stroke='#fff' stroke-opacity='.08'/><path d='M22 90v22' stroke='#fff' stroke-opacity='.07'/></g>`);

const LEAVES = svg(140, 140, `<g fill='none' stroke='#d9b26a' stroke-opacity='.14' stroke-width='1.2'>
<path d='M20 120C20 80 50 50 90 40 80 80 55 110 20 120z'/><path d='M20 120 90 40'/>
<path d='M100 130c0-20 15-35 35-38-4 20-16 33-35 38z'/><path d='M110 30c10-6 22-6 28 0-8 6-20 6-28 0z'/></g>`);

const CARBON = svg(8, 8, `<rect width='4' height='4' fill='#fff' fill-opacity='.025'/><rect x='4' y='4' width='4' height='4' fill='#fff' fill-opacity='.025'/>`);

export const CHAT_THEMES = [
  { id: "graphite", label: "AURA Graphite", bg: "", size: "" },
  { id: "doodle", label: "Classic Doodle", bg: `${DOODLE}, #0b141a`, size: "240px 240px" },
  { id: "dunes", label: "Copper Dunes", bg: `${DUNES}, radial-gradient(ellipse at 50% 0%, oklch(0.45 0.12 45 / .4), transparent 70%), oklch(0.15 0.012 50)`, size: "300px 90px, auto, auto" },
  { id: "nebula", label: "Cosmic Nebula", bg: `${STARS}, radial-gradient(ellipse at 20% 20%, oklch(0.4 0.18 300 / .45), transparent 55%), radial-gradient(ellipse at 85% 75%, oklch(0.4 0.15 240 / .45), transparent 55%), oklch(0.1 0.03 275)`, size: "180px 180px, auto, auto, auto" },
  { id: "circuit", label: "Cyber Circuit", bg: `${CIRCUIT}, radial-gradient(ellipse at 50% 100%, oklch(0.4 0.12 190 / .35), transparent 60%), oklch(0.12 0.02 220)`, size: "80px 80px, auto, auto" },
  { id: "tokyo", label: "Tokyo Rain", bg: `${RAIN}, linear-gradient(180deg, oklch(0.16 0.06 300), oklch(0.12 0.04 250) 60%, oklch(0.2 0.1 350 / .9))`, size: "60px 120px, auto" },
  { id: "botanical", label: "Gold Botanical", bg: `${LEAVES}, linear-gradient(180deg, oklch(0.2 0.045 165), oklch(0.13 0.03 170))`, size: "220px 220px, auto" },
  { id: "oled", label: "OLED Carbon", bg: `${CARBON}, #000`, size: "8px 8px, auto" },
] as const;
export type ChatThemeId = (typeof CHAT_THEMES)[number]["id"];
const KEY = "aura.chatTheme";
let active = false;

export function loadChatTheme(): ChatThemeId {
  try {
    const v = localStorage.getItem(KEY);
    if (CHAT_THEMES.some((t) => t.id === v)) return v as ChatThemeId;
  } catch { /* noop */ }
  return "graphite";
}

/** Show the wallpaper only while a conversation is open. */
export function setChatThemeActive(on: boolean) {
  active = on;
  applyChatTheme(loadChatTheme(), false);
}

export function applyChatTheme(id: ChatThemeId, save = true) {
  const t = CHAT_THEMES.find((x) => x.id === id) ?? CHAT_THEMES[0];
  if (save) { try { localStorage.setItem(KEY, id); } catch { /* noop */ } }
  if (typeof document === "undefined") return;
  const el = document.getElementById("aura-chat-bg");
  if (!el) return;
  const s = el.style;
  s.transition = "opacity .5s ease";
  if (!active || !t.bg) { s.background = ""; s.backgroundSize = ""; return; }
  s.background = t.bg;
  s.backgroundSize = t.size;
}
