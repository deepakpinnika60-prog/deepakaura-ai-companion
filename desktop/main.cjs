// AURA Desktop: opens AURA in its own window, runs the bundled companion silently and pairs it
// automatically. It also hosts Shadow: a small bar that floats over every app, screen capture
// with no picker (after the user turned Shadow on once), a see-through layer for ink and
// Shadow's own pointer, a global shortcut, and Esc / mouse watching while Shadow is acting.
const { app, BrowserWindow, shell, screen, ipcMain, globalShortcut, session, desktopCapturer, Tray, Menu } = require("electron");
const { fork } = require("child_process");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { cleanAction, pressesEsc, hits } = require("./sky-act.cjs");
const policy = require("./sky-policy.cjs");

const SITE = process.env.AURA_SITE_URL || "https://auramax.space";
const ORIGIN = new URL(SITE).origin;
const HOME = path.join(os.homedir(), ".aura-companion");
const CFG = path.join(HOME, "config.json");
const SKY_CFG = path.join(HOME, "sky.json");
const AUDIT = path.join(HOME, "sky-audit.jsonl");
const SHORTCUTS = ["Control+Space", "Alt+Space", "Control+Shift+Space", "Control+Alt+S"];
const BAR_W = 620, BAR_MIN = 64, BAR_MAX = 460, BAR_TOP = 10;
let companion, win, bar, overlay, tray;
let quitting = false, companionStarts = 0, askSeq = 0;
const asks = new Map();
// Clicking and typing is built for Windows. (Build machines set the second switch to check the wiring.)
const CAN_ACT = process.platform === "win32" || !!process.env.AURA_COMPANION_SHELL;
let barReady = false, overlaySolid = false, busy = false, quietUntil = 0, watch = null, lastCursor = null, lastUserEvent = 0, shortcutOk = false;
// The app's own gate: approvals the user gave on the card, how many steps a minute, and the card being shown.
const grants = new policy.Grants(), rate = new policy.RateGate();
let pendingReview = null, reviewSeq = 0, lastInk = null, lastSeen = "";
// While Shadow is pressing something, its own layer lets everything through: a drawing or note under the
// pointer must never take the click that was meant for the app beneath it.
let layerLocked = false, followTimer = null;
function lockLayer(on) {
  layerLocked = on;
  if (!alive(overlay)) return;
  try {
    if (on) { overlaySolid = false; overlay.setIgnoreMouseEvents(true); }
    else if (!overlaySolid) overlay.setIgnoreMouseEvents(true, { forward: true });
  } catch { /* the layer is optional */ }
}
/** Shadow's pointer on the layer rides on the real pointer while a step is moving it. */
function followPointer(on) {
  clearInterval(followTimer); followTimer = null;
  if (!on) return;
  const tick = () => {
    if (!alive(overlay) || !overlay.isVisible()) return;
    try {
      const p = screen.getCursorScreenPoint(), b = screen.getPrimaryDisplay().bounds;
      overlay.webContents.send("cursor", { x: num((p.x - b.x) / b.width), y: num((p.y - b.y) / b.height) });
    } catch { /* the layer is optional */ }
  };
  tick();
  followTimer = setInterval(tick, 16);
}

const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return {}; } };
const sky = { consent: false, shortcut: SHORTCUTS[0], ...readJson(SKY_CFG) };
if (!SHORTCUTS.includes(sky.shortcut)) sky.shortcut = SHORTCUTS[0];
sky.consent = sky.consent === true;
const saveSky = () => { try { fs.mkdirSync(HOME, { recursive: true }); fs.writeFileSync(SKY_CFG, JSON.stringify({ consent: sky.consent, shortcut: sky.shortcut })); } catch { /* settings stay for this run */ } };

const alive = (w) => !!w && !w.isDestroyed();
/** Only AURA's own pages may talk to the app; a sign-in page or any other site in the window gets nothing. */
const fromSite = (e) => { try { return new URL(e.senderFrame.url).origin === ORIGIN; } catch { return false; } };
const fromBar = (e) => alive(bar) && e.sender === bar.webContents && fromSite(e);
const fromOverlay = (e) => alive(overlay) && e.sender === overlay.webContents;
const tellBar = (event) => { if (alive(bar)) bar.webContents.send("sky:event", event); };
const info = () => ({ version: 14, platform: process.platform, consent: sky.consent, shortcut: sky.shortcut, shortcutOk, canAct: CAN_ACT });

// The helper that moves the mouse and types. The app owns it and talks to it directly, so there is
// no pairing to lose; if it ever stops, it is started again.
function startCompanion() {
  const script = path.join(__dirname, "aura-companion.mjs").replace("app.asar", "app.asar.unpacked");
  if (!fs.existsSync(script)) return;
  let child;
  try { child = fork(script, [], { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }, stdio: "ignore", windowsHide: true }); } catch { return; }
  companion = child;
  child.on("message", (m) => {
    const ask = m && asks.get(m.id);
    if (!ask) return;
    asks.delete(m.id); clearTimeout(ask.timer); companionStarts = 0;
    ask.done(m);
  });
  child.on("error", () => { /* reported by exit */ });
  child.on("exit", () => {
    if (companion === child) companion = null;
    for (const ask of asks.values()) { clearTimeout(ask.timer); ask.done({ ok: false, error: "helper" }); }
    asks.clear();
    if (!quitting && companionStarts++ < 20) setTimeout(() => { if (!companion && !quitting) startCompanion(); }, 1200);
  });
}
const askCompanion = (msg, ms) => new Promise((done) => {
  if (!companion || !companion.connected) { if (!companion && !quitting) startCompanion(); done({ ok: false, error: "helper" }); return; }
  const id = ++askSeq;
  const timer = setTimeout(() => { asks.delete(id); done({ ok: false, error: "timeout" }); }, ms);
  asks.set(id, { done, timer });
  try { companion.send({ kind: "sky", id, ...msg }); } catch { asks.delete(id); clearTimeout(timer); done({ ok: false, error: "helper" }); }
});
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
/** The title of the window that was in front after Shadow's last step. */
let lastFront = "";
/** A window's own handle, so the helper can tell Shadow's windows from the user's. */
const handle = (w) => { try { const b = w.getNativeWindowHandle(); return b.length >= 8 ? Number(b.readBigInt64LE(0)) : b.readInt32LE(0); } catch { return 0; } };

// ── The see-through layer ────────────────────────────────────────────────────────────────
function ensureOverlay() {
  if (alive(overlay)) return overlay;
  const b = screen.getPrimaryDisplay().bounds;
  overlay = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height, show: false, frame: false, transparent: true,
    resizable: false, movable: false, focusable: false, skipTaskbar: true, hasShadow: false, alwaysOnTop: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, preload: path.join(__dirname, "overlay-preload.cjs") },
  });
  overlaySolid = false;
  // Passing mouse movement is still reported, so the layer can show the × on a drawing under the pointer.
  overlay.setIgnoreMouseEvents(true, { forward: true });
  overlay.setAlwaysOnTop(true, "screen-saver");
  // Shadow must not see (or act on) its own drawings: keep them out of every screen capture.
  overlay.setContentProtection(true);
  overlay.loadFile(path.join(__dirname, "overlay.html"));
  return overlay;
}

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
const text = (v, max) => String(v ?? "").slice(0, max);
const word = (v, max = 12) => text(v, max).replace(/[^a-z_]/gi, "");
const ttl = (v, max) => Math.min(max, Math.max(0, Number(v) || 0));
/** Whatever the page sends is rebuilt from scratch: numbers 0-1, short text, fixed counts. */
function cleanInk(s) {
  const o = s && typeof s === "object" ? s : {};
  const at = (v) => (typeof v?.x === "number" && typeof v?.y === "number" ? { x: num(v.x), y: num(v.y) } : {});
  return {
    marks: (Array.isArray(o.marks) ? o.marks : []).slice(0, 12).map((m) => ({
      id: text(m.id, 24), kind: word(m.kind) || "point", x: num(m.x), y: num(m.y), w: num(m.w), h: num(m.h),
      path: Array.isArray(m.path) ? m.path.slice(0, 80).map(num) : [], label: text(m.label, 80), tone: m.tone === "act" ? "act" : "guide", ttl: ttl(m.ttl, 20000),
    })),
    notes: (Array.isArray(o.notes) ? o.notes : []).slice(0, 3).map((n) => ({
      id: text(n.id, 24), text: text(n.text, 400), color: word(n.color), background: word(n.background), size: n.size === "large" ? "large" : "normal", ttl: ttl(n.ttl, 60000), ...at(n),
    })),
    cursor: o.cursor && typeof o.cursor === "object" ? { x: num(o.cursor.x), y: num(o.cursor.y), ms: Math.min(2000, Math.max(0, Number(o.cursor.ms) || 0)), label: text(o.cursor.label, 80) } : null,
    click: Math.max(0, Math.floor(Number(o.click) || 0)),
    // The approval card is the app's own: a page cannot put one on the screen or word it.
    review: null,
    glow: o.glow === true,
  };
}

function showInk(raw) {
  try {
    if (raw !== undefined) lastInk = cleanInk(raw);
    const p = pendingReview;
    const state = { ...(lastInk || cleanInk(null)), review: p ? { id: p.id, text: p.text, ...(p.at || {}) } : null };
    const empty = !state.marks.length && !state.notes.length && !state.cursor && !state.review && !state.glow;
    if (empty && !alive(overlay)) return;
    const layer = ensureOverlay();
    const push = () => { if (alive(layer)) layer.webContents.send("ink", state); };
    if (layer.webContents.isLoading()) layer.webContents.once("did-finish-load", push); else push();
    if (!empty) layer.showInactive();
  } catch { /* drawing on screen is optional; everything else must keep working */ }
}
/** Puts the app's approval card on the screen and waits for the user: "approved", "declined", "expired" or "cancelled". */
function askUser(line, at) {
  settleReview("cancelled");
  return new Promise((resolve) => {
    const id = ++reviewSeq;
    pendingReview = { id, text: text(line, 300), at, resolve, timer: setTimeout(() => { if (pendingReview && pendingReview.id === id) settleReview("expired"); }, policy.REVIEW_MS) };
    showInk();
  });
}
function settleReview(answer) {
  const p = pendingReview;
  if (!p) return;
  pendingReview = null;
  clearTimeout(p.timer);
  showInk();
  p.resolve(answer);
}
/** The laptop's own record of every step asked of it: what, the verdict and how it went. Typed text is never written. */
function audit(a, level, outcome, note) {
  try {
    fs.mkdirSync(HOME, { recursive: true });
    try { if (fs.statSync(AUDIT).size > 512 * 1024) fs.renameSync(AUDIT, AUDIT + ".1"); } catch { /* no record yet */ }
    fs.appendFileSync(AUDIT, JSON.stringify(policy.auditEntry(a, level, outcome, note)) + "\n");
  } catch { /* the record is best effort; the step is not held up by it */ }
}
function readAudit(max) {
  try {
    return fs.readFileSync(AUDIT, "utf8").trim().split("\n").slice(-max).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}

function hideOverlay() {
  if (!alive(overlay)) return;
  // The card is still waiting for an answer: it stays on the screen.
  if (pendingReview) return;
  if (overlaySolid) { overlaySolid = false; overlay.setIgnoreMouseEvents(true, { forward: true }); }
  overlay.hide();
}

// ── The floating bar ─────────────────────────────────────────────────────────────────────
/** Top centre of the main screen; after a drag it settles in the nearest of left, centre and right. */
function barSpot(slot, height) {
  const a = screen.getPrimaryDisplay().workArea;
  const x = slot === "left" ? a.x + 12 : slot === "right" ? a.x + a.width - BAR_W - 12 : a.x + Math.round((a.width - BAR_W) / 2);
  return { x, y: a.y + BAR_TOP, width: BAR_W, height };
}
let barSlot = "center", barHeight = BAR_MIN, snapTimer = null;
function snapBar() {
  if (!alive(bar)) return;
  const a = screen.getPrimaryDisplay().workArea, [x] = bar.getPosition();
  const mid = x + BAR_W / 2 - a.x;
  barSlot = mid < a.width / 3 ? "left" : mid > (a.width * 2) / 3 ? "right" : "center";
  bar.setBounds(barSpot(barSlot, barHeight));
}

function createBar() {
  barReady = false;
  bar = new BrowserWindow({
    ...barSpot(barSlot, BAR_MIN), show: false, frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false,
    fullscreenable: false, skipTaskbar: true, hasShadow: false, alwaysOnTop: true, title: "Shadow", backgroundColor: "#00000000",
    webPreferences: { contextIsolation: true, nodeIntegration: false, preload: path.join(__dirname, "preload.cjs") },
  });
  bar.setAlwaysOnTop(true, "screen-saver");
  try { bar.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); } catch { /* not on every system */ }
  bar.setContentProtection(true);
  bar.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  // The bar only ever shows AURA's own bar page.
  bar.webContents.on("will-navigate", (e, url) => { try { if (new URL(url).origin !== ORIGIN) e.preventDefault(); } catch { e.preventDefault(); } });
  bar.on("moved", () => { clearTimeout(snapTimer); snapTimer = setTimeout(snapBar, 180); });
  bar.on("closed", () => { bar = null; settleReview("cancelled"); grants.clear(); setBusy(false); hideOverlay(); });
  bar.loadURL(`${SITE}/skycloud/bar`);
}

function openBar() {
  if (!sky.consent) { openSetup(); return false; }
  if (!alive(bar)) createBar();
  else if (barReady) { bar.setBounds(barSpot(barSlot, barHeight)); bar.show(); bar.focus(); tellBar({ type: "shown" }); }
  return true;
}
function hideBar() {
  if (!alive(bar) || !bar.isVisible()) return;
  bar.hide();
  settleReview("cancelled"); grants.clear();
  tellBar({ type: "hidden" });
  setBusy(false);
  hideOverlay();
}
const toggleBar = () => (alive(bar) && bar.isVisible() ? hideBar() : openBar());

function openSetup() {
  if (!alive(win)) { createWindow("/skycloud"); return; }
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
  win.loadURL(`${SITE}/skycloud`);
}

// ── Stop keys and "your mouse wins" ──────────────────────────────────────────────────────
// Esc is taken from other apps only while Shadow is acting or waiting on a review.
const escOn = () => { try { globalShortcut.register("Escape", () => { settleReview("declined"); tellBar({ type: "escape" }); }); } catch { /* Stop on the bar still works */ } };
const escOff = () => { try { globalShortcut.unregister("Escape"); } catch { /* was not registered */ } };
function setBusy(on) {
  if (on === busy) return;
  busy = on;
  if (on) {
    escOn();
    lastCursor = screen.getCursorScreenPoint();
    watch = setInterval(() => {
      const p = screen.getCursorScreenPoint(), now = Date.now();
      const moved = Math.abs(p.x - lastCursor.x) + Math.abs(p.y - lastCursor.y) > 3;
      lastCursor = p;
      if (moved && now > quietUntil && now - lastUserEvent > 150) { lastUserEvent = now; tellBar({ type: "user-input" }); }
    }, 70);
  } else {
    escOff();
    clearInterval(watch); watch = null;
  }
}

function bindShortcut() {
  for (const s of SHORTCUTS) { try { globalShortcut.unregister(s); } catch { /* not ours */ } }
  try { shortcutOk = globalShortcut.register(sky.shortcut, toggleBar); } catch { shortcutOk = false; }
}

/** Does one judged action through the helper, then reads the screen again so the result can be checked. */
async function carryOut(a) {
    const own = [handle(bar), handle(overlay)].filter((h) => h > 0);
    // What can be pressed on the screen right now, read from Windows by name. Nothing is touched.
    // Also which window is in front and whether it is a dialog box, so a popup that appeared is named, not guessed.
    const scan = async (ms) => { const r = await askCompanion({ op: "act", action: { type: "scan" }, own }, ms); return r.ok ? { seen: text(r.result, 12000), front: text(r.front, 160), dialog: r.dialog === true } : { seen: "", front: "", dialog: false }; };
    // Did the screen's controls change since they were last read? That is the evidence a step did something.
    const sawChange = (s) => { const changed = !!s.seen && s.seen !== lastSeen; if (s.seen) lastSeen = s.seen; return changed; };
    if (a.type === "look") { const s = await scan(9000); if (s.front) lastFront = s.front; sawChange(s); return { ok: true, result: s.seen, settled: true }; }
    // The words in the window in front, read from Windows. Nothing is touched.
    if (a.type === "read") { const r = await askCompanion({ op: "act", action: a, own }, 14000); return r.ok ? { ok: true, result: text(r.result, 3200), settled: true } : { ok: false, error: text(r.error, 300) }; }
    // The laptop's own tools: files, commands, the clipboard, window layout. No pointer travels, and a
    // command may take minutes, so the helper is given the time the command was given.
    if (a.type === "files" || a.type === "run" || a.type === "clip" || a.type === "window") {
      const wait = a.type === "run" ? ((a.secs || 60) + 20) * 1000 : a.type === "files" ? 90000 : 20000;
      const r = await askCompanion({ op: "act", action: a, own }, wait);
      if (!r.ok) return { ok: false, error: text(r.error, 600) };
      const out = { ok: true, result: text(r.result, 60000), settled: true };
      if (a.type === "files" && a.op === "organize" && a.to) {
        out.verified = /^organization verified:/.test(out.result);
        out.check = out.verified ? "Every moved file was checked at its destination" : "Organization incomplete; inspect the per-file report";
      }
      // A file job is checked by looking again: is the thing where it should be, or gone?
      const where = a.type === "files" ? { write: a.path, append: a.path, mkdir: a.path, move: a.to, copy: a.to, delete: a.path }[a.op] : undefined;
      if (where) {
        const c = await askCompanion({ op: "act", action: { type: "files", op: "info", path: where }, own }, 15000);
        const gone = a.op === "delete";
        out.verified = gone ? !c.ok : c.ok === true;
        out.check = gone ? (c.ok ? "it is still there" : "it is no longer there") : c.ok ? text(c.result, 200) : "it could not be found afterwards";
      }
      // Files and the clipboard leave the screen as it was; a command or a moved window may not.
      const changes = (a.type === "run" && (a.op === "run" || a.op === "start")) || (a.type === "window" && a.op !== "list");
      if (!changes) return out;
      // The command already returned its exit/output; observe now rather than sleeping unconditionally.
      const s = await scan(4000);
      if (s.front) lastFront = s.front;
      return s.seen ? { ...out, seen: s.seen, changed: sawChange(s) } : out;
    }
    const esc = busy && pressesEsc(a);
    let done;
    // The bar is invisible to Shadow's eyes; a click aimed behind it must reach what is behind it.
    const through = alive(bar) && bar.isVisible() && hits(a, bar.getBounds(), screen.getPrimaryDisplay().bounds);
    quietUntil = Date.now() + 8000;
    if (esc) escOff();
    if (through) bar.setIgnoreMouseEvents(true);
    // Steps that move the pointer: the layer is see-through to the mouse and its pointer follows the real one.
    const moves = a.type === "click" || a.type === "double_click" || a.type === "right_click" || a.type === "drag" || a.type === "stroke" || a.type === "scroll" || (a.type === "type" && typeof a.nx === "number");
    if (moves) { lockLayer(true); followPointer(true); }
    try {
      const r = await askCompanion({ op: "act", action: a, own }, 30000);
      if (!r.ok) return { ok: false, error: text(r.error, 300) };
      // Where the click really landed, so Shadow's own pointer is drawn there.
      const at = r.at && typeof r.at.nx === "number" && typeof r.at.ny === "number" ? { at: { x: num(r.at.nx), y: num(r.at.ny) } } : {};
      done = { ok: true, result: text(r.result, 600), ...at, settled: true };
    } finally {
      quietUntil = Date.now() + 250;
      if (moves) { followPointer(false); lockLayer(false); }
      if (through && alive(bar)) bar.setIgnoreMouseEvents(false);
      if (esc && busy) escOn();
    }
    if (a.type === "wait") return done;
    // Select/copy changes neither layout nor the controls list. These are executed, NOT verified:
    // clipboard read or a final look must prove the result. Never skip navigation, paste or mixed chords.
    if (a.type === "key" && /^(?:\^a|\^c)+$/.test(a.keys || "")) return done;
    // The helper has already read the field back. Typing alone needs no whole-window scan;
    // submitting or a failed read-back still follows the full observation path below.
    if (a.type === "type" && !a.keys && /the field shows the text/.test(done.result)) return done;
    // Give the screen a moment to react, then read what is on it now: the next step is aimed from
    // those names and positions rather than from a guess at the picture.
    const slow = a.type === "open_url" || a.type === "open_app";
    if (slow) await pause(80);
    let s = await scan(4000);
    // Nothing has changed yet: the app may still be reacting. Look once more before saying that it did nothing.
    // Text typed into a box changes no control, so that is not waited for.
    const textOnly = a.type === "type" && !a.keys;
    // A focus-only click does not change the controls; scanning twice cannot prove that it did.
    // Navigation and scrolling can react late, so retain the second observation there.
    const mayLoad = slow || a.type === "key" || a.type === "scroll";
    if (!textOnly && mayLoad && s.seen === lastSeen && (!s.front || s.front === lastFront)) { await pause(slow ? 180 : 80); const again = await scan(4000); if (again.seen) s = again; }
    const opened = a.type === "open_app" || a.type === "open_url";
    // A window nobody asked for (a prompt, a popup, an error box) is said in words, so the next step deals with it.
    if (s.front && lastFront && s.front !== lastFront && !opened) done.result = text(`${done.result}; ${s.dialog ? "a dialog box" : "a different window"} is now in front: "${s.front}" (before: "${lastFront}")`, 900);
    else if (s.dialog) done.result = text(`${done.result}; a dialog box is in front: "${s.front}"`, 900);
    if (s.front) lastFront = s.front;
    const changed = s.seen ? sawChange(s) : undefined;
    // Scrolling that moved nothing is said so: the pointer was not over something that scrolls.
    if (a.type === "scroll" && changed === false) done.result = text(`${done.result}, but the controls on the screen did not move. Check the newest frame: if the picture did not move either, the pointer was not over something that scrolls, or it is already at the ${a.amount < 0 ? "top" : "end"}. Aim inside the list or page itself (its mark, or x and y), or click in it and press pagedown or pageup`, 900);
    return s.seen ? { ...done, seen: s.seen, changed } : done;
}

function wireIpc() {
  ipcMain.handle("sky:info", (e) => (fromSite(e) ? info() : null));
  ipcMain.handle("sky:setup", (e, o) => {
    if (!fromSite(e)) return null;
    if (o && typeof o.consent === "boolean") { sky.consent = o.consent; if (!o.consent && alive(bar)) bar.close(); }
    if (o && SHORTCUTS.includes(o.shortcut)) { sky.shortcut = o.shortcut; bindShortcut(); }
    saveSky();
    return info();
  });
  // AURA's own pages hold this link anyway; handing it over keeps laptop control working when the page lost it.
  ipcMain.handle("sky:pair", (e) => (fromSite(e) ? text(readJson(CFG).token, 96) : ""));
  // Is this laptop ready to be clicked and typed on? Asking also wakes the helper up.
  ipcMain.handle("sky:control", async (e) => {
    if (!fromBar(e)) return { ok: false, error: "refused" };
    if (!CAN_ACT) return { ok: false, error: "windows" };
    let r = await askCompanion({ op: "status" }, 45000);
    for (let i = 0; i < 3 && r.error === "helper"; i++) { await pause(1200); r = await askCompanion({ op: "status" }, 45000); }
    if (!r.ok) return { ok: false, error: text(r.error, 40) };
    return r.shell ? { ok: false, error: "shell", detail: text(r.shell, 200) } : { ok: true, paused: r.paused === true };
  });
  // One action, straight to the helper. Only the bar may ask, and only for what cleanAction lets through.
  ipcMain.handle("sky:act", async (e, raw) => {
    if (!fromBar(e)) return { ok: false, error: "refused" };
    if (!CAN_ACT) return { ok: false, error: "windows" };
    const a = cleanAction(raw);
    if (!a) return { ok: false, error: "invalid" };
    // The app's own verdict, whatever the page decided: never, only with the user's yes for this exact step, or go.
    const verdict = policy.judge(a);
    if (verdict.level === "refuse") { audit(a, "refuse", "refused", verdict.why); return { ok: false, error: "policy", detail: verdict.why }; }
    if (verdict.level === "review" && !grants.take(a, Date.now())) { audit(a, "review", "needs-approval"); return { ok: false, error: "approval", detail: verdict.why }; }
    if (!policy.onlyReads(a) && !rate.allow(Date.now())) { audit(a, verdict.level, "rate"); return { ok: false, error: "rate" }; }
    const done = await carryOut(a);
    if (!policy.onlyReads(a)) audit(a, verdict.level, done.ok ? "done" : "failed", done.ok ? "" : done.error);
    return done;
  });
  ipcMain.handle("sky:open", (e) => (fromSite(e) ? openBar() : false));
  ipcMain.on("sky:hide", (e) => { if (fromBar(e)) hideBar(); });
  ipcMain.on("sky:resize", (e, h) => {
    if (!fromBar(e)) return;
    barHeight = Math.min(BAR_MAX, Math.max(BAR_MIN, Math.round(Number(h) || BAR_MIN)));
    bar.setBounds(barSpot(barSlot, barHeight));
    // The first size report means the page has drawn itself: only then is the bar shown.
    if (!barReady) { barReady = true; bar.show(); bar.focus(); tellBar({ type: "shown" }); }
  });
  ipcMain.on("sky:ink", (e, state) => { if (fromBar(e)) showInk(state); });
  ipcMain.on("sky:busy", (e, on) => { if (fromBar(e)) setBusy(on === true); });
  ipcMain.on("sky:acting", (e, ms) => { if (fromBar(e)) quietUntil = Date.now() + Math.min(5000, Math.max(0, Number(ms) || 0)); });
  ipcMain.on("overlay:hit", (e, on) => {
    if (!fromOverlay(e) || layerLocked || on === overlaySolid) return;
    overlaySolid = on === true;
    if (overlaySolid) overlay.setIgnoreMouseEvents(false); else overlay.setIgnoreMouseEvents(true, { forward: true });
  });
  ipcMain.on("overlay:removed", (e, id) => { if (fromOverlay(e)) tellBar({ type: "removed", id: text(id, 24) }); });
  // Only a click on the app's own card answers a review; the page cannot say yes for the user.
  ipcMain.on("overlay:review", (e, ok) => { if (fromOverlay(e) && pendingReview) settleReview(ok === true ? "approved" : "declined"); });
  ipcMain.on("sky:review-cancel", (e) => { if (fromBar(e)) settleReview("cancelled"); });
  // Asks the user about one exact action. A yes is kept for that action alone, for a short time, and is used up by it.
  ipcMain.handle("sky:review", async (e, raw) => {
    if (!fromBar(e)) return { ok: false, error: "refused" };
    const a = cleanAction(raw);
    if (!a) return { ok: false, error: "invalid" };
    const verdict = policy.judge(a);
    if (verdict.level === "refuse") { audit(a, "refuse", "refused", verdict.why); return { ok: false, error: "policy", detail: verdict.why }; }
    const at = typeof a.nx === "number" && typeof a.ny === "number" ? { x: a.nx, y: a.ny } : null;
    const answer = await askUser(`${policy.describe(a)}. ${verdict.why || "Shadow asked you to look at this step first."}`, at);
    audit(a, verdict.level, answer);
    if (answer !== "approved") return { ok: false, error: answer };
    grants.issue(a, Date.now());
    return { ok: true };
  });
  ipcMain.handle("sky:audit", (e) => (fromSite(e) ? readAudit(80) : []));
  ipcMain.on("overlay:idle", (e) => { if (fromOverlay(e)) hideOverlay(); });
}

/** The main screen goes straight to Shadow's bar, with no picker, and to nothing else. */
function wireCapture() {
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    let allowed = false;
    try { allowed = sky.consent && alive(bar) && request.frame === bar.webContents.mainFrame && new URL(request.securityOrigin).origin === ORIGIN; } catch { allowed = false; }
    if (!allowed) { try { callback({}); } catch { /* refused */ } return; }
    desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: 0, height: 0 } }).then((sources) => {
      const main = String(screen.getPrimaryDisplay().id);
      const source = sources.find((s) => s.display_id === main) || sources[0];
      if (source) callback({ video: source }); else callback({});
    }).catch(() => { try { callback({}); } catch { /* refused */ } });
  });
}

// Wait (up to ~10s) for the companion to publish a fresh one-time pair code.
async function waitForPairCode() {
  for (let i = 0; i < 50; i++) {
    const c = readJson(CFG);
    if (c.pairCode) return c.pairCode;
    if (c.token && i > 5) return ""; // already paired earlier — window storage keeps the token
    await new Promise((r) => setTimeout(r, 200));
  }
  return "";
}

async function createWindow(page = "/") {
  win = new BrowserWindow({
    width: 1200, height: 800, minWidth: 380, minHeight: 600,
    backgroundColor: "#0b0d12", title: "AURA", autoHideMenuBar: true,
    icon: path.join(__dirname, "icon.png"),
    webPreferences: { contextIsolation: true, nodeIntegration: false, preload: path.join(__dirname, "preload.cjs") },
  });
  // Closing AURA closes Shadow with it; nothing keeps watching the screen afterwards.
  win.on("closed", () => { win = null; for (const w of [bar, overlay]) { try { if (alive(w)) w.destroy(); } catch { /* already gone */ } } });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  const code = companion ? await waitForPairCode() : "";
  if (alive(win)) win.loadURL(code ? `${SITE}${page}?auraPair=${code}` : `${SITE}${page}`);
}

function createTray() {
  try {
    tray = new Tray(path.join(__dirname, "icon.png"));
    tray.setToolTip("AURA");
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: "Open Shadow", click: () => openBar() },
      { label: "Open AURA", click: () => (alive(win) ? (win.show(), win.focus()) : createWindow()) },
      { type: "separator" },
      { label: "Quit", click: () => app.quit() },
    ]));
    tray.on("click", () => openBar());
  } catch { /* no tray on this system */ }
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (alive(win)) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
  app.whenReady().then(() => { startCompanion(); wireIpc(); wireCapture(); bindShortcut(); createTray(); createWindow(); });
  app.on("before-quit", () => { quitting = true; });
  app.on("will-quit", () => { quitting = true; globalShortcut.unregisterAll(); clearInterval(watch); companion?.kill(); });
  app.on("window-all-closed", () => { quitting = true; companion?.kill(); app.quit(); });
}
