// What the Sky Cloud bar may ask this laptop to do. Whatever the page sends is rebuilt from scratch:
// a known kind of action, positions as 0-1 of the main screen, short text, a normal web address.
const TYPES = ["click", "double_click", "right_click", "type", "key", "scroll", "drag", "open_url", "open_app", "look", "read", "wait"];
// Links that only ever open an app at a place: a chat, a new email, a settings page. Never a file or a command.
const APP_LINK = /^(mailto|tel|sms|whatsapp|tg|msteams|zoommtg|spotify|bingmaps|ms-settings|ms-clock|ms-photos|ms-calculator|onenote):[^\s"<>|\u0000-\u001f]{1,580}$/i;
const POINTER = ["click", "double_click", "right_click", "drag"];
const frac = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1 ? v : undefined);
const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
const whole = (v, min, max, fallback) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);

function cleanAction(raw) {
  const o = raw && typeof raw === "object" ? raw : {};
  if (!TYPES.includes(o.type)) return null;
  const a = { type: o.type };
  for (const k of ["nx", "ny", "nx2", "ny2"]) { const v = frac(o[k]); if (v !== undefined) a[k] = v; }
  if (POINTER.includes(a.type) && (a.nx === undefined || a.ny === undefined)) return null;
  if (a.type === "drag" && (a.nx2 === undefined || a.ny2 === undefined)) return null;
  // The name of the thing being clicked: the helper uses it to land on that control exactly.
  // Typing may name its field too: with a position, the field is clicked before the text goes in.
  const aimed = POINTER.includes(a.type) || (a.type === "type" && a.nx !== undefined && a.ny !== undefined);
  if (aimed) { const target = str(o.target, 160).replace(/[\u0000-\u001f]/g, " ").trim(); if (target) a.target = target; }
  // How long the real pointer takes to travel there, in milliseconds.
  if (aimed && typeof o.glide === "number") { const glide = whole(o.glide, 0, 800, 0); if (glide > 0) a.glide = glide; }
  if (a.type === "type") { a.text = str(o.text, 2000); if (!a.text) return null; const keys = str(o.keys, 60); if (keys) a.keys = keys; if (o.clear === true) a.clear = true; }
  if (a.type === "key") { a.keys = str(o.keys, 60); if (!a.keys) return null; }
  if (a.type === "scroll") a.amount = whole(o.amount, -20, 20, 3);
  if (a.type === "wait") a.ms = whole(o.ms, 0, 5000, 900);
  if (a.type === "open_url") { a.url = str(o.url, 600); if (!/^https?:\/\/[^\s]+$/i.test(a.url) && !APP_LINK.test(a.url)) return null; }
  if (a.type === "open_app") {
    a.app = str(o.app, 260).trim();
    // A program name, a Windows settings page or something on a local drive; never a network path or another link type.
    const scheme = /^([a-z][a-z0-9+.-]+):/i.exec(a.app);
    if (!a.app || /[\u0000-\u001f<>"|]/.test(a.app) || /^[\\/]{2}/.test(a.app) || a.app.includes("..") || (scheme && scheme[1].toLowerCase() !== "ms-settings")) return null;
  }
  return a;
}

/** Sky Cloud is pressing Esc itself: that key must reach the app, not stop the task. */
const pressesEsc = (a) => (a.type === "key" || a.type === "type") && /\{ESC(APE)?\}/i.test(a.keys || "");

/** True when a pointer action lands on the given window (the bar hides what is behind it from Sky Cloud's eyes, not from its hand). */
function hits(a, rect, screen) {
  if (!(POINTER.includes(a.type) || a.type === "type") || !rect || !screen) return false;
  const inside = (nx, ny) => {
    if (nx === undefined || ny === undefined) return false;
    const x = screen.x + nx * screen.width, y = screen.y + ny * screen.height;
    return x >= rect.x - 4 && x <= rect.x + rect.width + 4 && y >= rect.y - 4 && y <= rect.y + rect.height + 4;
  };
  return inside(a.nx, a.ny) || inside(a.nx2, a.ny2);
}

module.exports = { cleanAction, pressesEsc, hits };
