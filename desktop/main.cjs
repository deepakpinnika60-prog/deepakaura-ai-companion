// AURA Desktop: opens AURA in its own window, runs the bundled companion silently and pairs it
// automatically. It also hosts Sky Cloud: a small bar that floats over every app, screen capture
// with no picker (after the user turned Sky Cloud on once), a see-through layer for ink and
// Sky Cloud's own pointer, a global shortcut, and Esc / mouse watching while Sky Cloud is acting.
const { app, BrowserWindow, shell, screen, ipcMain, globalShortcut, session, desktopCapturer, Tray, Menu } = require("electron");
const { fork } = require("child_process");
const path = require("path");
const fs = require("fs");
const os = require("os");

const SITE = process.env.AURA_SITE_URL || "https://auramax.space";
const ORIGIN = new URL(SITE).origin;
const HOME = path.join(os.homedir(), ".aura-companion");
const CFG = path.join(HOME, "config.json");
const SKY_CFG = path.join(HOME, "sky.json");
const SHORTCUTS = ["Control+Space", "Alt+Space", "Control+Shift+Space", "Control+Alt+S"];
const BAR_W = 620, BAR_MIN = 64, BAR_MAX = 460, BAR_TOP = 10;
let companion, win, bar, overlay, tray;
let barReady = false, overlaySolid = false, busy = false, quietUntil = 0, watch = null, lastCursor = null, lastUserEvent = 0, shortcutOk = false;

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
const info = () => ({ version: 2, platform: process.platform, consent: sky.consent, shortcut: sky.shortcut, shortcutOk, canAct: process.platform === "win32" });

function startCompanion() {
  const script = path.join(__dirname, "aura-companion.mjs").replace("app.asar", "app.asar.unpacked");
  if (!fs.existsSync(script)) return;
  companion = fork(script, [], { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }, stdio: "ignore", windowsHide: true });
}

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
  // Sky Cloud must not see (or act on) its own drawings: keep them out of every screen capture.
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
    review: o.review && typeof o.review === "object" ? { id: Number(o.review.id) || 0, text: text(o.review.text, 160), ...at(o.review) } : null,
  };
}

function showInk(raw) {
  try {
    const state = cleanInk(raw);
    const empty = !state.marks.length && !state.notes.length && !state.cursor && !state.review;
    if (empty && !alive(overlay)) return;
    const layer = ensureOverlay();
    const push = () => { if (alive(layer)) layer.webContents.send("ink", state); };
    if (layer.webContents.isLoading()) layer.webContents.once("did-finish-load", push); else push();
    if (!empty) layer.showInactive();
  } catch { /* drawing on screen is optional; everything else must keep working */ }
}
function hideOverlay() {
  if (!alive(overlay)) return;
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
    fullscreenable: false, skipTaskbar: true, hasShadow: false, alwaysOnTop: true, title: "Sky Cloud", backgroundColor: "#00000000",
    webPreferences: { contextIsolation: true, nodeIntegration: false, preload: path.join(__dirname, "preload.cjs") },
  });
  bar.setAlwaysOnTop(true, "screen-saver");
  try { bar.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); } catch { /* not on every system */ }
  bar.setContentProtection(true);
  bar.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  // The bar only ever shows AURA's own bar page.
  bar.webContents.on("will-navigate", (e, url) => { try { if (new URL(url).origin !== ORIGIN) e.preventDefault(); } catch { e.preventDefault(); } });
  bar.on("moved", () => { clearTimeout(snapTimer); snapTimer = setTimeout(snapBar, 180); });
  bar.on("closed", () => { bar = null; setBusy(false); hideOverlay(); });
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
// Esc is taken from other apps only while Sky Cloud is acting or waiting on a review.
function setBusy(on) {
  if (on === busy) return;
  busy = on;
  if (on) {
    try { globalShortcut.register("Escape", () => tellBar({ type: "escape" })); } catch { /* Stop on the bar still works */ }
    lastCursor = screen.getCursorScreenPoint();
    watch = setInterval(() => {
      const p = screen.getCursorScreenPoint(), now = Date.now();
      const moved = Math.abs(p.x - lastCursor.x) + Math.abs(p.y - lastCursor.y) > 3;
      lastCursor = p;
      if (moved && now > quietUntil && now - lastUserEvent > 150) { lastUserEvent = now; tellBar({ type: "user-input" }); }
    }, 70);
  } else {
    try { globalShortcut.unregister("Escape"); } catch { /* was not registered */ }
    clearInterval(watch); watch = null;
  }
}

function bindShortcut() {
  for (const s of SHORTCUTS) { try { globalShortcut.unregister(s); } catch { /* not ours */ } }
  try { shortcutOk = globalShortcut.register(sky.shortcut, toggleBar); } catch { shortcutOk = false; }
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
    if (!fromOverlay(e) || on === overlaySolid) return;
    overlaySolid = on === true;
    if (overlaySolid) overlay.setIgnoreMouseEvents(false); else overlay.setIgnoreMouseEvents(true, { forward: true });
  });
  ipcMain.on("overlay:removed", (e, id) => { if (fromOverlay(e)) tellBar({ type: "removed", id: text(id, 24) }); });
  ipcMain.on("overlay:review", (e, ok) => { if (fromOverlay(e)) tellBar({ type: "review", ok: ok === true }); });
  ipcMain.on("overlay:idle", (e) => { if (fromOverlay(e)) hideOverlay(); });
}

/** The main screen goes straight to Sky Cloud's bar, with no picker, and to nothing else. */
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
  // Closing AURA closes Sky Cloud with it; nothing keeps watching the screen afterwards.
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
      { label: "Open Sky Cloud", click: () => openBar() },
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
  app.on("will-quit", () => { globalShortcut.unregisterAll(); clearInterval(watch); });
  app.on("window-all-closed", () => { companion?.kill(); app.quit(); });
}
