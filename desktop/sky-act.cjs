// What the Shadow bar may ask this laptop to do. Whatever the page sends is rebuilt from scratch:
// a known kind of action, positions as 0-1 of the main screen, short text, a normal web address.
const { canonKeys } = require("./sky-keys.cjs");
const TYPES = ["click", "double_click", "right_click", "type", "key", "scroll", "drag", "stroke", "open_url", "open_app", "look", "read", "wait", "files", "run", "clip", "window"];
// The laptop's own tools and the jobs each one does. src/lib/skycloud/skyProtocol.ts keeps the same lists.
const OPS = {
  files: ["list", "find", "read", "write", "append", "mkdir", "move", "copy", "delete", "zip", "unzip", "info", "organize"],
  run: ["run", "start", "output", "stop"],
  clip: ["read", "write"],
  window: ["list", "focus", "left", "right", "maximize", "minimize", "restore", "close", "desktop"],
};
const TEXT_MAX = 60000;
// A path on this laptop: no network shares, no climbing out with "..", nothing a file name cannot hold.
const pathy = (v) => { const p = str(v, 260).trim(); return p && !/[\u0000-\u001f<>"|?*]/.test(p) && !/^[\\/]{2}/.test(p) && !p.split(/[\\/]/).includes("..") ? p : ""; };
// Commands that could ruin the computer or hide what they run are refused here too, whatever the page decided.
const RUIN = /\bformat(\.com)?\s+[a-z]:|\b(diskpart|bcdedit|vssadmin|mkfs\w*|fdisk)\b|\bcipher\s+\/w|\bdd\s+if=|[\\/]windows[\\/]system32|%(systemroot|windir)%|\$env:(systemroot|windir)|-e(nc(odedcommand)?)?\s+[a-z0-9+/=]{24,}|frombase64string|\biex\b|invoke-expression|\bmshta\b|set-mppreference|disablerealtimemonitoring/i;
const ruinous = (cmd) => RUIN.test(String(cmd).replace(/\^(.)/g, "$1"));
// Links that only ever open an app at a place: a chat, a new email, a settings page. Never a file or a command.
const APP_LINK = /^(mailto|tel|sms|whatsapp|tg|msteams|zoommtg|spotify|bingmaps|ms-settings|ms-clock|ms-photos|ms-calculator|onenote):[^\s"<>|\u0000-\u001f]{1,580}$/i;
const POINTER = ["click", "double_click", "right_click", "drag", "stroke"];
// What the model said a step is: the app's own rules (sky-policy.cjs) can only be made stricter by it.
const RISKS = ["delete", "pay", "install", "account", "credential", "send", "submit"];
const frac = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1 ? v : undefined);
const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
// Keys in one written form (ctrl+c and ^c are the same press), so the app's rules read what will really be pressed.
const keysOf = (v) => canonKeys(str(v, 60)).slice(0, 90);
// Scrolling is counted in notches of the wheel; a figure too big to be notches was meant as pixels.
const notches = (v) => { if (typeof v !== "number" || !Number.isFinite(v) || v === 0) return 3; const n = Math.abs(v) > 20 ? v / 100 : v; return Math.min(20, Math.max(-20, n > 0 ? Math.max(1, Math.round(n)) : Math.min(-1, Math.round(n)))); };
const whole = (v, min, max, fallback) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);

function cleanAction(raw) {
  const o = raw && typeof raw === "object" ? raw : {};
  if (!TYPES.includes(o.type)) return null;
  const a = { type: o.type };
  for (const k of ["nx", "ny", "nx2", "ny2"]) { const v = frac(o[k]); if (v !== undefined) a[k] = v; }
  if (a.type === "stroke") {
    if (!Array.isArray(o.points) || o.points.length < 4 || o.points.length > 320 || o.points.length % 2 || o.points.some((v) => frac(v) === undefined)) return null;
    a.points = [...o.points]; a.nx = a.points[0]; a.ny = a.points[1];
  }
  if (POINTER.includes(a.type) && (a.nx === undefined || a.ny === undefined)) return null;
  if (a.type === "drag" && (a.nx2 === undefined || a.ny2 === undefined)) return null;
  // The name of the thing being clicked: the helper uses it to land on that control exactly.
  // Typing may name its field too: with a position, the field is clicked before the text goes in.
  const aimed = POINTER.includes(a.type) || (a.type === "type" && a.nx !== undefined && a.ny !== undefined);
  if (aimed) { const target = str(o.target, 160).replace(/[\u0000-\u001f]/g, " ").trim(); if (target) a.target = target; }
  // Aimed at one control from the list of what is on the screen: if that control is no longer there, nothing is pressed.
  if (aimed && a.target && o.strict === true) a.strict = true;
  // What the step is about, for the app's own rules only: the helper never aims by it.
  const about = str(o.about, 160).replace(/[\u0000-\u001f]/g, " ").trim();
  if (about) a.about = about;
  if (RISKS.includes(o.risk)) a.risk = o.risk;
  // How long the real pointer takes to travel there, in milliseconds.
  if (aimed && typeof o.glide === "number") { const glide = whole(o.glide, 0, 800, 0); if (glide > 0) a.glide = glide; }
  if (a.type === "type") { a.text = str(o.text, TEXT_MAX); if (!a.text) return null; const keys = keysOf(o.keys); if (keys) a.keys = keys; if (o.clear === true) a.clear = true; }
  if (a.type === "key") { a.keys = keysOf(o.keys); if (!a.keys) return null; }
  if (a.type === "scroll") a.amount = notches(o.amount);
  if (a.type === "wait") a.ms = whole(o.ms, 0, 5000, 900);
  if (a.type === "open_url") { a.url = str(o.url, 600); if (!/^https?:\/\/[^\s]+$/i.test(a.url) && !APP_LINK.test(a.url)) return null; }
  if (a.type === "open_app") {
    a.app = str(o.app, 260).trim();
    // A program name, a Windows settings page or something on a local drive; never a network path or another link type.
    const scheme = /^([a-z][a-z0-9+.-]+):/i.exec(a.app);
    if (!a.app || /[\u0000-\u001f<>"|]/.test(a.app) || /^[\\/]{2}/.test(a.app) || a.app.includes("..") || (scheme && scheme[1].toLowerCase() !== "ms-settings")) return null;
  }
  if (OPS[a.type]) {
    if (!OPS[a.type].includes(o.op)) return null;
    a.op = o.op;
  }
  if (a.type === "files") {
    const path = pathy(o.path), to = pathy(o.to);
    if (a.op === "find") { a.text = str(o.text, 200).trim(); if (!a.text) return null; if (path) a.path = path; return a; }
    if (!path) return null;
    a.path = path;
    if (a.op === "write" || a.op === "append") { if (typeof o.text !== "string") return null; a.text = str(o.text, TEXT_MAX); }
    if (a.op === "move" || a.op === "copy" || a.op === "zip") { if (!to) return null; a.to = to; }
    if ((a.op === "unzip" || a.op === "organize") && to) a.to = to;
  }
  if (a.type === "run") {
    if (a.op === "run" || a.op === "start") {
      a.cmd = str(o.cmd, 1200).trim();
      if (!a.cmd || /[\u0000-\u001f]/.test(a.cmd) || ruinous(a.cmd)) return null;
      const cwd = pathy(o.cwd);
      if (cwd) a.cwd = cwd;
      a.secs = whole(o.amount, 1, 300, 60);
    } else { const id = str(o.text, 12).trim(); if (/^j\d{1,6}$/.test(id)) a.text = id; }
  }
  if (a.type === "clip" && a.op === "write") { a.text = str(o.text, TEXT_MAX); if (!a.text) return null; }
  if (a.type === "window") { const app = str(o.app, 120).replace(/[\u0000-\u001f]/g, " ").trim(); if (app) a.app = app; }
  return a;
}

/** Shadow is pressing Esc itself: that key must reach the app, not stop the task. */
const pressesEsc = (a) => (a.type === "key" || a.type === "type") && /\{ESC(APE)?\}/i.test(a.keys || "");

/** True when a pointer action lands on the given window (the bar hides what is behind it from Shadow's eyes, not from its hand). */
function hits(a, rect, screen) {
  if (!(POINTER.includes(a.type) || a.type === "type") || !rect || !screen) return false;
  const inside = (nx, ny) => {
    if (nx === undefined || ny === undefined) return false;
    const x = screen.x + nx * screen.width, y = screen.y + ny * screen.height;
    return x >= rect.x - 4 && x <= rect.x + rect.width + 4 && y >= rect.y - 4 && y <= rect.y + rect.height + 4;
  };
  return inside(a.nx, a.ny) || inside(a.nx2, a.ny2) || (a.points || []).some((_, i) => i % 2 === 0 && inside(a.points[i], a.points[i + 1]));
}

module.exports = { cleanAction, pressesEsc, hits, ruinous, notches, OPS, TYPES };
