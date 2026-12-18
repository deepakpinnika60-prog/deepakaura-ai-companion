// AURA Desktop — opens AURA in its own window, runs the bundled companion silently,
// and pairs it automatically (no pairing code for the user to type).
const { app, BrowserWindow, shell, screen } = require("electron");
const { fork } = require("child_process");
const path = require("path");
const fs = require("fs");
const os = require("os");

const SITE = process.env.AURA_SITE_URL || "https://deepakaura.lovable.app";
const CFG = path.join(os.homedir(), ".aura-companion", "config.json");
let companion;

function startCompanion() {
  const script = path.join(__dirname, "aura-companion.mjs").replace("app.asar", "app.asar.unpacked");
  companion = fork(script, [], { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }, stdio: "ignore", windowsHide: true });
  companion.on("message", (m) => { if (m && m.type === "overlay" && Array.isArray(m.marks)) showMarks(m.marks); });
}

// Sky Cloud ink: a see-through, click-through layer over the main screen. It never takes focus or
// clicks, is hidden from screen capture, and goes away a moment after the last mark fades.
let overlay, overlayTimer;
function showMarks(marks) {
  try {
    if (!overlay || overlay.isDestroyed()) {
      const b = screen.getPrimaryDisplay().bounds;
      overlay = new BrowserWindow({
        x: b.x, y: b.y, width: b.width, height: b.height, show: false, frame: false, transparent: true,
        resizable: false, movable: false, focusable: false, skipTaskbar: true, hasShadow: false, alwaysOnTop: true,
        webPreferences: { contextIsolation: true, nodeIntegration: false },
      });
      overlay.setIgnoreMouseEvents(true);
      overlay.setAlwaysOnTop(true, "screen-saver");
      overlay.setContentProtection(true);
      overlay.loadFile(path.join(__dirname, "overlay.html"));
    }
    const push = () => overlay.webContents.executeJavaScript(`window.setMarks(${JSON.stringify(marks)})`).catch(() => {});
    if (overlay.webContents.isLoading()) overlay.webContents.once("did-finish-load", push); else push();
    clearTimeout(overlayTimer);
    if (marks.length) {
      overlay.showInactive();
      const longest = Math.max(...marks.map((m) => Number(m.ttl) || 6000));
      overlayTimer = setTimeout(() => { if (overlay && !overlay.isDestroyed()) overlay.hide(); }, longest + 500);
    } else overlay.hide();
  } catch { /* drawing on screen is optional; the laptop tasks must keep working */ }
}

const readCfg = () => { try { return JSON.parse(fs.readFileSync(CFG, "utf8")); } catch { return {}; } };

// Wait (up to ~10s) for the companion to publish a fresh one-time pair code.
async function waitForPairCode() {
  for (let i = 0; i < 50; i++) {
    const c = readCfg();
    if (c.pairCode) return c.pairCode;
    if (c.token && i > 5) return ""; // already paired earlier — window storage keeps the token
    await new Promise((r) => setTimeout(r, 200));
  }
  return "";
}

async function createWindow() {
  const win = new BrowserWindow({
    width: 1200, height: 800, minWidth: 380, minHeight: 600,
    backgroundColor: "#0b0d12", title: "AURA", autoHideMenuBar: true,
    icon: path.join(__dirname, "icon.png"),
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  // The see-through layer must not keep the app alive after the AURA window is closed.
  win.on("closed", () => { try { if (overlay && !overlay.isDestroyed()) overlay.destroy(); } catch { /* already gone */ } });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  const code = await waitForPairCode();
  win.loadURL(code ? `${SITE}/?auraPair=${code}` : SITE);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.whenReady().then(() => { startCompanion(); createWindow(); });
  app.on("window-all-closed", () => { companion?.kill(); app.quit(); });
}
