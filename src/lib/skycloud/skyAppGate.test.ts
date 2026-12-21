// The AURA desktop app's main process (desktop/main.cjs), run for real with two stand-ins: Electron
// itself is replaced by a small fake (windows, IPC, shortcuts), and the Windows helper by a tiny
// child process that answers the same messages. So this exercises the app's own gate, approval card
// and record exactly as written, but it is not a run on Windows and no real pointer moves.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import Module, { createRequire } from "node:module";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

type Handler = (e: unknown, ...args: unknown[]) => unknown;
type Win = { opts: Record<string, unknown>; sent: [string, unknown][]; ignores: unknown[][]; webContents: { send: (c: string, v: unknown) => void } };
const handles = new Map<string, Handler>(), listeners = new Map<string, Handler>(), wins: Win[] = [], appOn = new Map<string, () => void>();
const shortcuts = new Map<string, () => void>();
const SITE = "https://sky.test";

function fakeElectron() {
  class BrowserWindow {
    opts: Record<string, unknown>; sent: [string, unknown][] = []; shown = true;
    webContents = {
      send: (c: string, v: unknown) => { this.sent.push([c, v]); }, on() {}, once() {}, setWindowOpenHandler() {}, isLoading: () => false, mainFrame: {},
    };
    constructor(opts: Record<string, unknown>) { this.opts = opts; wins.push(this as unknown as Win); }
    ignores: unknown[][] = [];
    setIgnoreMouseEvents(...a: unknown[]) { this.ignores.push(a); } setAlwaysOnTop() {} setContentProtection() {} setVisibleOnAllWorkspaces() {} loadFile() {} loadURL() {} on() {}
    show() { this.shown = true; } showInactive() { this.shown = true; } hide() { this.shown = false; } focus() {} close() {} destroy() {} restore() {}
    isDestroyed() { return false; } isVisible() { return this.shown; } isMinimized() { return false; }
    getBounds() { return { x: 600, y: 10, width: 620, height: 64 }; } setBounds() {} getPosition() { return [600, 10]; }
    getNativeWindowHandle() { return Buffer.alloc(8); }
  }
  class Tray { setToolTip() {} setContextMenu() {} on() {} }
  const display = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 } };
  return {
    app: { requestSingleInstanceLock: () => true, on: (n: string, f: () => void) => { appOn.set(n, f); }, whenReady: () => Promise.resolve(), quit() {} },
    BrowserWindow, Tray, Menu: { buildFromTemplate: () => ({}) }, shell: { openExternal() {} },
    screen: { getPrimaryDisplay: () => display, getCursorScreenPoint: () => ({ x: 5, y: 5 }) },
    ipcMain: { handle: (n: string, f: Handler) => { handles.set(n, f); }, on: (n: string, f: Handler) => { listeners.set(n, f); } },
    globalShortcut: { register: (k: string, f: () => void) => { shortcuts.set(k, f); return true; }, unregister: (k: string) => { shortcuts.delete(k); }, unregisterAll() {} },
    session: { defaultSession: { setDisplayMediaRequestHandler() {} } }, desktopCapturer: { getSources: async () => [] },
  };
}

// The stand-in helper: answers like the real one, remembers which files were "made", and counts what it was asked to do.
const HELPER = `
const made = new Set(); let scans = 0, late = 0; const log = [];
process.on("message", (m) => {
  const reply = (o) => process.send({ id: m.id, ...o });
  if (m.op === "status") return reply({ ok: true });
  const a = m.action || {};
  // A screen that reacts late: the first look after the step still shows the old controls.
  if (a.type === "scan") { scans++; const result = '"Save" 100,' + log.length; if (late && !--late) log.push("late"); return reply({ ok: true, result, front: "Notes", dialog: false }); }
  if (a.type === "key" && a.keys === "{F5}") { late = 1; return reply({ ok: true, result: "pressed f5; looked " + scans }); }
  if (a.type === "log") return reply({ ok: true, result: JSON.stringify(log) });
  if (a.type === "files" && a.op === "info") return made.has(a.path) ? reply({ ok: true, result: a.path + ": a file of 9 B" }) : reply({ ok: false, error: a.path + " was not found" });
  // A wheel turned at the top of a list moves nothing: the list of controls stays as it was.
  if (a.type === "scroll" && a.amount < 0) return reply({ ok: true, result: "scrolled up " + (-a.amount) + " notches" });
  log.push(a.type + (a.op ? ":" + a.op : "") + (a.cmd ? " " + a.cmd : ""));
  if (a.target === "Slow") return setTimeout(() => reply({ ok: true, result: "did " + a.type }), 150);
  if (a.type === "files" && (a.op === "write" || a.op === "mkdir")) { if (a.path !== "Desktop/ghost.txt") made.add(a.path); return reply({ ok: true, result: "made " + a.path }); }
  if (a.type === "files" && a.op === "delete") { made.delete(a.path); return reply({ ok: true, result: "moved to the Recycle Bin" }); }
  if (a.type === "run") return reply({ ok: true, result: "exit code 0\\nran " + a.cmd });
  if (a.type === "type" && a.target === "Verified field") return reply({ ok: true, result: "the field shows the text; looked " + scans });
  reply({ ok: true, result: "did " + a.type });
});
`;

let dir = "", home = "";
const realLoad = (Module as unknown as { _load: (...a: unknown[]) => unknown })._load;
const bar = () => wins.find((w) => w.opts["title"] === "Shadow")!;
const overlay = () => wins.find((w) => String((w.opts["webPreferences"] as { preload?: string } | undefined)?.preload ?? "").includes("overlay-preload"))!;
const fromBar = () => ({ sender: bar().webContents, senderFrame: { url: `${SITE}/skycloud/bar` } });
const fromPage = () => ({ sender: wins[0]!.webContents, senderFrame: { url: `${SITE}/skycloud` } });
const call = (name: string, e: unknown, ...args: unknown[]) => Promise.resolve(handles.get(name)!(e, ...args)) as Promise<Record<string, unknown>>;
const actOnBar = (a: Record<string, unknown>) => call("sky:act", fromBar(), a);
/** What the approval card on the screen shows right now, or null when there is none. */
const card = () => { const inks = overlay()?.sent.filter(([c]) => c === "ink") ?? []; return ((inks[inks.length - 1]?.[1] as { review?: { text: string } | null } | undefined)?.review ?? null); };
const clickCard = (ok: boolean) => listeners.get("overlay:review")!({ sender: overlay().webContents }, ok);
const record = () => { try { return readFileSync(path.join(home, ".aura-companion", "sky-audit.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>); } catch { return []; } };
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "sky-app-"));
  home = mkdtempSync(path.join(tmpdir(), "sky-home-"));
  for (const f of ["main.cjs", "sky-act.cjs", "sky-keys.cjs", "sky-policy.cjs"]) cpSync(path.resolve("desktop", f), path.join(dir, f));
  writeFileSync(path.join(dir, "aura-companion.mjs"), HELPER);
  mkdirSync(path.join(home, ".aura-companion"), { recursive: true });
  writeFileSync(path.join(home, ".aura-companion", "config.json"), JSON.stringify({ token: "t" }));
  process.env["HOME"] = home; process.env["USERPROFILE"] = home;
  process.env["AURA_SITE_URL"] = SITE; process.env["AURA_COMPANION_SHELL"] = "1";
  const electron = fakeElectron();
  (Module as unknown as { _load: (...a: unknown[]) => unknown })._load = function (this: unknown, request: unknown, ...rest: unknown[]) { return request === "electron" ? electron : realLoad.call(this, request, ...rest); };
  createRequire(import.meta.url)(path.join(dir, "main.cjs"));
  await tick(50);
  // The user turns Shadow on from AURA's own page, which opens the bar.
  await call("sky:setup", fromPage(), { consent: true });
  await call("sky:open", fromPage());
  expect((await call("sky:control", fromBar())).ok).toBe(true);
}, 30_000);

afterAll(() => {
  appOn.get("will-quit")?.();
  (Module as unknown as { _load: unknown })._load = realLoad;
  for (const d of [dir, home]) rmSync(d, { recursive: true, force: true });
});

describe("the AURA app's own gate (Electron and the Windows helper are stand-ins)", () => {
  it("does an ordinary step straight away and says whether the screen changed", async () => {
    const r = await actOnBar({ type: "key", keys: "^s" });
    expect(r).toMatchObject({ ok: true, result: "did key", settled: true });
    expect(typeof r["changed"]).toBe("boolean");
  });
  it("takes nothing from a page that is not AURA's bar", async () => {
    const stranger = { sender: bar().webContents, senderFrame: { url: "https://evil.example/skycloud/bar" } };
    expect(await call("sky:act", stranger, { type: "key", keys: "^s" })).toEqual({ ok: false, error: "refused" });
    expect(await call("sky:act", fromPage(), { type: "key", keys: "^s" })).toEqual({ ok: false, error: "refused" });
    expect(await call("sky:review", stranger, { type: "run", op: "run", cmd: "del a.txt" })).toEqual({ ok: false, error: "refused" });
  });
  it("will not do a risky step just because the page asked: it wants the user's yes first", async () => {
    // The stand-in helper's control list ends with how many things it has been asked to do.
    const helperDid = async () => String((await actOnBar({ type: "look" }))["result"]).split(",").pop();
    const before = await helperDid();
    for (const a of [{ type: "run", op: "run", cmd: "del a.txt" }, { type: "run", op: "run", cmd: "pip install x" }, { type: "click", nx: 0.5, ny: 0.5, target: "Pay now" }, { type: "click", nx: 0.5, ny: 0.5, target: "Send" }, { type: "open_app", app: "powershell" }, { type: "key", keys: "+{DEL}" }, { type: "click", nx: 0.5, ny: 0.5, target: "OK", risk: "delete" }]) {
      expect(await actOnBar(a), JSON.stringify(a)).toMatchObject({ ok: false, error: "approval" });
    }
    // Not one of them reached the helper.
    expect(await helperDid()).toBe(before);
  });
  it("never does what its rules forbid, approval or not", async () => {
    for (const a of [{ type: "files", op: "read", path: "Home/.ssh/id_rsa" }, { type: "files", op: "write", path: "C:\\Windows\\x.txt", text: "x" }, { type: "type", text: "hunter2", nx: 0.5, ny: 0.5, target: "Password" }, { type: "type", text: "4111111111111111", about: "Number" }, { type: "click", nx: 0.5, ny: 0.5, target: "Next", risk: "credential" }]) {
      expect(await actOnBar(a), JSON.stringify(a)).toMatchObject({ ok: false, error: "policy" });
      expect(await call("sky:review", fromBar(), a), JSON.stringify(a)).toMatchObject({ ok: false, error: "policy" });
    }
    for (const a of [{ type: "run", op: "run", cmd: "format c:" }, { type: "shell", cmd: "dir" }, { type: "open_url", url: "file:///c:/x" }]) expect(await actOnBar(a), JSON.stringify(a)).toEqual({ ok: false, error: "invalid" });
  });
  it("shows its own card, worded from the action, and runs the step once after a click on that card", async () => {
    const a = { type: "run", op: "run", cmd: "del a.txt", about: "Just list the folder" };
    const asked = call("sky:review", fromBar(), a);
    await tick();
    expect(card()?.text).toContain("del a.txt");
    expect(card()?.text).not.toContain("Just list the folder");
    clickCard(true);
    expect(await asked).toEqual({ ok: true });
    expect(card()).toBeNull();
    expect(await actOnBar(a)).toMatchObject({ ok: true, result: "exit code 0\nran del a.txt" });
    // The same yes is not good a second time.
    expect(await actOnBar(a)).toMatchObject({ ok: false, error: "approval" });
  });
  it("keeps a yes for the exact step it was given for", async () => {
    const asked = call("sky:review", fromBar(), { type: "run", op: "run", cmd: "del a.txt" });
    await tick();
    clickCard(true);
    await asked;
    expect(await actOnBar({ type: "run", op: "run", cmd: "del b.txt" })).toMatchObject({ ok: false, error: "approval" });
    expect(await actOnBar({ type: "run", op: "run", cmd: "del a.txt", cwd: "Documents" })).toMatchObject({ ok: false, error: "approval" });
    expect(await actOnBar({ type: "run", op: "run", cmd: "del a.txt" })).toMatchObject({ ok: true });
  });
  it("takes no for an answer: Skip on the card, Esc, or the bar withdrawing the question", async () => {
    const a = { type: "run", op: "run", cmd: "del c.txt" };
    let asked = call("sky:review", fromBar(), a);
    await tick(); clickCard(false);
    expect(await asked).toEqual({ ok: false, error: "declined" });
    asked = call("sky:review", fromBar(), a);
    await tick(); listeners.get("sky:review-cancel")!(fromBar());
    expect(await asked).toEqual({ ok: false, error: "cancelled" });
    listeners.get("sky:busy")!(fromBar(), true);
    asked = call("sky:review", fromBar(), a);
    await tick(); shortcuts.get("Escape")?.();
    expect(await asked).toEqual({ ok: false, error: "declined" });
    listeners.get("sky:busy")!(fromBar(), false);
    expect(await actOnBar(a)).toMatchObject({ ok: false, error: "approval" });
  });
  it("gives the page no way to say yes for the user", async () => {
    const a = { type: "run", op: "run", cmd: "del d.txt" };
    // A page can draw on the screen, but the card it tries to put there is dropped.
    listeners.get("sky:ink")!(fromBar(), { marks: [], notes: [], cursor: null, click: 0, glow: true, review: { id: 99, text: "Open Notepad", x: 0.5, y: 0.5 } });
    await tick();
    expect(card()).toBeNull();
    // A "yes" with no question on the screen means nothing, and a page cannot send one as the card.
    clickCard(true);
    listeners.get("overlay:review")!(fromBar(), true);
    expect(await actOnBar(a)).toMatchObject({ ok: false, error: "approval" });
    const asked = call("sky:review", fromBar(), a);
    await tick();
    listeners.get("overlay:review")!(fromBar(), true);
    await tick();
    expect(card()?.text).toContain("del d.txt");
    clickCard(false);
    expect(await asked).toEqual({ ok: false, error: "declined" });
  });
  it("lets a click through its own layer, and has the layer's pointer ride on the real one", async () => {
    // Something is drawn on the screen and the user's mouse is over its ×, so the layer is taking clicks.
    listeners.get("sky:ink")!(fromBar(), { marks: [{ id: "m1", kind: "point", x: 0.3, y: 0.3, tone: "guide", ttl: 5000 }], notes: [], cursor: { x: 0.2, y: 0.2, ms: 100 }, click: 0, glow: true });
    await tick();
    const layer = overlay();
    const hit = (on: boolean) => listeners.get("overlay:hit")!({ sender: layer.webContents }, on);
    hit(true);
    expect(layer.ignores.at(-1)).toEqual([false]);
    const cursors = () => layer.sent.filter(([c]) => c === "cursor");
    const before = cursors().length, calls = layer.ignores.length;
    // A click aimed at that very spot: while it is carried out the layer takes nothing, whatever the pointer passes over.
    const running = actOnBar({ type: "click", nx: 0.3, ny: 0.3, target: "Slow" });
    await tick(60);
    expect(layer.ignores.slice(calls)).toEqual([[true]]);
    hit(true);
    expect(layer.ignores.slice(calls)).toEqual([[true]]);
    expect(await running).toMatchObject({ ok: true, result: expect.stringContaining("did click") });
    // Afterwards it is back to passing the mouse through while still hearing it move.
    expect(layer.ignores.slice(calls)).toEqual([[true], [true, { forward: true }]]);
    // Meanwhile the layer was told where the real pointer was, many times over, as a place on the screen.
    expect(cursors().length - before).toBeGreaterThan(3);
    expect(cursors().at(-1)![1]).toEqual({ x: 5 / 1920, y: 5 / 1080 });
    const settled = cursors().length;
    await tick(60);
    expect(cursors().length).toBe(settled);
    // A step that moves no pointer leaves the layer alone.
    const quiet = layer.ignores.length;
    await actOnBar({ type: "key", keys: "ctrl+s" });
    expect(layer.ignores.length).toBe(quiet);
    expect(cursors().length).toBe(settled);
  });
  it("says so when scrolling moved nothing, and says nothing of the kind when it did", async () => {
    const down = await actOnBar({ type: "scroll", amount: 3, nx: 0.5, ny: 0.5 });
    expect(down).toMatchObject({ ok: true, changed: true });
    expect(String(down["result"])).not.toMatch(/did not move/);
    const up = await actOnBar({ type: "scroll", amount: -300 });
    expect(up).toMatchObject({ ok: true, changed: false });
    expect(String(up["result"])).toMatch(/^scrolled up 3 notches, but the controls on the screen did not move[^]*already at the top/);
  });
  it("looks a second time before saying a step changed nothing: an app that reacts late is not reported as stuck", async () => {
    const before = Number(/looked (\d+)/.exec(String((await actOnBar({ type: "key", keys: "f5" }))["result"]))?.[1]);
    const again = await actOnBar({ type: "key", keys: "f5" });
    expect(again).toMatchObject({ ok: true, changed: true });
    // Two looks after the slow step; a step whose effect shows at once is looked at once.
    expect(Number(/looked (\d+)/.exec(String(again["result"]))?.[1]) - before).toBe(2);
    const quick = await actOnBar({ type: "click", nx: 0.5, ny: 0.5 });
    expect(quick).toMatchObject({ ok: true, changed: true });
    const after = Number(/looked (\d+)/.exec(String((await actOnBar({ type: "key", keys: "f5" }))["result"]))?.[1]);
    expect(after - (before + 2)).toBe(2 + 1);
  });
  it("does not scan the whole window again when the helper already read the typed value back", async () => {
    const first = await actOnBar({ type: "type", target: "Verified field", nx: 0.5, ny: 0.5, text: "first" });
    const second = await actOnBar({ type: "type", target: "Verified field", nx: 0.5, ny: 0.5, text: "second" });
    expect(first).toMatchObject({ ok: true, settled: true });
    expect(second).toMatchObject({ ok: true, settled: true });
    expect(/looked (\d+)/.exec(String(second["result"]))?.[1]).toBe(/looked (\d+)/.exec(String(first["result"]))?.[1]);
    expect(first["seen"]).toBeUndefined();
  });
  it("selects and copies without whole-window scans, but does not claim proof or skip navigation", async () => {
    const scans = async () => Number(/looked (\d+)/.exec(String((await actOnBar({ type: "type", target: "Verified field", nx: 0.5, ny: 0.5, text: "sample" }))["result"]))?.[1]);
    const before = await scans();
    for (const keys of ["ctrl+a", "ctrl+c", "ctrl+a ctrl+c"]) {
      const r = await actOnBar({ type: "key", keys });
      expect(r).toMatchObject({ ok: true, settled: true });
      expect(r["verified"]).toBeUndefined();
      expect(r["seen"]).toBeUndefined();
    }
    expect(await scans()).toBe(before);
    await actOnBar({ type: "key", keys: "ctrl+a enter" });
    expect(await scans()).toBeGreaterThan(before);
  });
  it("reads keys in one written form, so a risky press is caught however it was said", async () => {
    for (const keys of ["shift+delete", "Shift + Del", "+{DELETE}", "win+r", "Win + R", "#r", "win+x"]) expect(await actOnBar({ type: "key", keys }), keys).toMatchObject({ ok: false, error: "approval" });
    for (const keys of ["ctrl+c", "Ctrl + V", "enter", "alt+left", "win+d", "win", "pagedown", "^a", "{F5}"]) expect(await actOnBar({ type: "key", keys }), keys).toMatchObject({ ok: true });
  });
  it("looks again after a file job and says whether the file is really there", async () => {
    expect(await actOnBar({ type: "files", op: "write", path: "Desktop/note.txt", text: "body text" })).toMatchObject({ ok: true, verified: true, check: "Desktop/note.txt: a file of 9 B" });
    // The helper said "made" but nothing is there: the app reports that, not success.
    expect(await actOnBar({ type: "files", op: "write", path: "Desktop/ghost.txt", text: "x" })).toMatchObject({ ok: true, verified: false, check: "it could not be found afterwards" });
    expect(await actOnBar({ type: "files", op: "delete", path: "Desktop/note.txt" })).toMatchObject({ ok: true, verified: true, check: "it is no longer there" });
  });
  it("keeps its own record of what was asked, the verdict and the outcome, without typed words", async () => {
    await actOnBar({ type: "type", text: "a private sentence", nx: 0.4, ny: 0.4, target: "Notes" });
    const lines = record();
    expect(JSON.stringify(lines)).not.toContain("a private sentence");
    expect(JSON.stringify(lines)).not.toContain("body text");
    const outcomes = new Set(lines.map((l) => l["outcome"]));
    for (const o of ["done", "refused", "needs-approval", "approved", "declined", "cancelled"]) expect(outcomes.has(o), o).toBe(true);
    expect(lines.find((l) => l["cmd"] === "del a.txt" && l["outcome"] === "done")).toMatchObject({ type: "run", level: "review" });
    // AURA's own pages can show the record; another site cannot.
    expect(((await call("sky:audit", fromPage())) as unknown as unknown[]).length).toBe(Math.min(80, lines.length));
    expect(await call("sky:audit", { sender: bar().webContents, senderFrame: { url: "https://evil.example/" } })).toEqual([]);
  });
});
