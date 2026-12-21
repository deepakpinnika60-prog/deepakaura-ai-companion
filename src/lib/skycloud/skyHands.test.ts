// Sky Cloud's hands: how keys are written down, how the controls on the screen are numbered, and how
// the laptop helper turns text and keys into what PowerShell runs. The helper's own code is read from
// its file and run here; where PowerShell is installed its output is run for real, but none of this
// is a run on Windows and no real pointer moves.
import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { canonKeys } from "./skyKeys";
import { SkyMarks } from "./skyMarks";
import { buildSkyInstruction, parseAction, parsePlan, skyNotches, skyTools } from "./skyProtocol";
import { isRisky } from "./skyGuard";

const require_ = createRequire(import.meta.url);
const appKeys = (require_("../../../desktop/sky-keys.cjs") as { canonKeys: (v: unknown) => string }).canonKeys;
const { cleanAction, notches } = require_("../../../desktop/sky-act.cjs") as { cleanAction: (a: unknown) => Record<string, unknown> | null; notches: (v: unknown) => number };
const policy = require_("../../../desktop/sky-policy.cjs") as { judge: (a: unknown) => { level: string } };
const helper = readFileSync("public/companion/aura-companion.mjs", "utf8");

/** Every way a key press gets written, and the one form it becomes. */
const KEYS: [string, string][] = [
  ["ctrl+c", "^c"], ["Ctrl+C", "^c"], ["CTRL + C", "^c"], ["ctrl c", "^c"], ["ctrl-c", "^c"], ["control+v", "^v"], ["^c", "^c"],
  ["ctrl+shift+t", "^+t"], ["Ctrl + Shift + Esc", "^+{ESC}"], ["alt+f4", "%{F4}"], ["%{F4}", "%{F4}"], ["Alt+Left", "%{LEFT}"], ["alt+tab", "%{TAB}"],
  ["enter", "{ENTER}"], ["Enter", "{ENTER}"], ["return", "{ENTER}"], ["{enter}", "{ENTER}"], ["{Return}", "{ENTER}"], ["{ENTER}", "{ENTER}"], ["~", "~"],
  ["esc", "{ESC}"], ["Escape", "{ESC}"], ["{ESCAPE}", "{ESC}"], ["tab", "{TAB}"], ["shift+tab", "+{TAB}"], ["+{TAB}", "+{TAB}"], ["{TAB 3}", "{TAB 3}"],
  ["backspace", "{BACKSPACE}"], ["delete", "{DELETE}"], ["del", "{DELETE}"], ["shift+delete", "+{DELETE}"], ["Shift + Del", "+{DELETE}"],
  ["pagedown", "{PGDN}"], ["Page Down", "{PGDN}"], ["page up", "{PGUP}"], ["{PGDN}", "{PGDN}"], ["ctrl+end", "^{END}"], ["ctrl+home", "^{HOME}"],
  ["up", "{UP}"], ["down arrow", "{DOWN}"], ["arrow left", "{LEFT}"], ["ArrowRight", "{RIGHT}"], ["up up down", "{UP}{UP}{DOWN}"], ["tab tab enter", "{TAB}{TAB}{ENTER}"],
  ["f5", "{F5}"], ["F11", "{F11}"], ["ctrl+f5", "^{F5}"], ["space", "{SPACE}"], ["ctrl+space", "^{SPACE}"],
  ["win", "^{ESC}"], ["Windows", "^{ESC}"], ["win+d", "#d"], ["Win + E", "#e"], ["cmd+r", "#r"], ["win+shift+s", "#+s"], ["win+up", "#{UP}"], ["^{ESC}", "^{ESC}"],
  ["ctrl+a ctrl+c", "^a^c"], ["ctrl+a, ctrl+c", "^a^c"], ["^a^c", "^a^c"], ["^a{DELETE}", "^a{DELETE}"], ["ctrl+1", "^1"], ["ctrl++", "^{+}"], ["ctrl+minus", "^-"], ["ctrl+enter", "^{ENTER}"],
  // Text that is not key names is left exactly as it was.
  ["hello world", "hello world"], ["a", "a"], ["C", "C"], ["5", "5"], ["hello{ENTER}", "hello{ENTER}"], ["", ""], ["   ", ""],
];

describe("keys are understood however they are said", () => {
  it("turns names, chords and the SendKeys form into one written form", () => {
    for (const [said, written] of KEYS) expect(canonKeys(said), JSON.stringify(said)).toBe(written);
  });
  it("is the same rule in the page and in the desktop app", () => {
    const more = ["Ctrl+Alt+Delete", "shift+f10", "alt + space", "{f2}", "ctrl+z ctrl+y", "win+r", "{LWIN}", "{win}", "+{DEL}", "^+{TAB}", "ctrl+tab", "meta+l", "option+left", "ctrl+page down", "{BS 4}", "^ +c", "ctrl+", "+", "x y z", "{}{", "ctrl+hello", "press enter", "\u0000enter\n"];
    for (const said of [...KEYS.map((k) => k[0]), ...more]) expect(appKeys(said), JSON.stringify(said)).toBe(canonKeys(said));
  });
  it("is settled: writing a written form down again changes nothing", () => {
    for (const [, written] of KEYS) expect(canonKeys(written), written).toBe(written);
  });
  it("reaches the action, and the safety rules, in that form", () => {
    expect(parseAction({ action: "key", keys: "Ctrl + C", target: "", risk: "none" })).toMatchObject({ action: "key", keys: "^c" });
    expect(parseAction({ action: "type", text: "hi", keys: "enter", target: "", risk: "none" })).toMatchObject({ keys: "{ENTER}" });
    // A press that deletes for good or opens the Run box or the system menu is reviewed, however it was said; everyday ones are not.
    for (const keys of ["shift+delete", "Shift + Del", "+{DEL}", "win+r", "Win+R", "#r", "win+x", "{LWIN}"]) {
      expect(isRisky(parseAction({ action: "key", keys, target: "", risk: "none" })!), keys).toBe(true);
      expect(policy.judge(cleanAction({ type: "key", keys })).level, keys).toBe("review");
    }
    for (const keys of ["ctrl+c", "enter", "win+d", "win", "alt+f4", "ctrl+shift+t", "delete", "ctrl+r", "ctrl+x"]) {
      expect(isRisky(parseAction({ action: "key", keys, target: "", risk: "none" })!), keys).toBe(false);
      expect(policy.judge(cleanAction({ type: "key", keys })).level, keys).toBe("run");
    }
  });
});

describe("scrolling is counted in notches", () => {
  it("takes notches as they are and a figure too big to be notches as pixels, the same in the page and the app", () => {
    for (const [given, want] of [[3, 3], [-3, -3], [1, 1], [20, 20], [-20, -20], [21, 1], [99, 1], [100, 1], [300, 3], [-460, -5], [1000, 10], [5000, 20], [-99999, -20], [0, 3], [0.4, 1], [-0.4, -1], [2.6, 3]] as const) {
      expect(skyNotches(given), String(given)).toBe(want);
      expect(notches(given), String(given)).toBe(want);
      expect(parseAction({ action: "scroll", amount: given, target: "", risk: "none" })?.amount, String(given)).toBe(want);
    }
    expect(notches("down")).toBe(3);
    expect(notches(Number.NaN)).toBe(3);
  });
});

describe("the controls on the screen are numbered", () => {
  it("reads the list with or without kinds and skips what is not a control", () => {
    const m = new SkyMarks();
    expect(m.read('"Save" button 100,50; "File" 20,10; junk; "Name" box 500,500; "Bad" item 5000,10')).toBe('1 "Save" button 100,50; 2 "File" 20,10; 3 "Name" box 500,500');
    expect(m.get(1)).toEqual({ id: 1, name: "Save", kind: "button", x: 0.1, y: 0.05 });
    expect(m.get(2)).toMatchObject({ name: "File", kind: "" });
    expect(m.get(4)).toBeUndefined();
    expect(m.read("")).toBe("");
    expect(m.read(undefined)).toBe("");
    expect(m.size).toBe(0);
  });
  it("keeps a number with its control across lists and never hands it to another", () => {
    const m = new SkyMarks();
    m.read('"A" item 10,10; "B" item 10,20; "B" item 10,30; "Go" button 90,90');
    // Scrolled: A left, the Bs moved up, C came in, Go stayed.
    expect(m.read('"B" item 10,10; "B" item 10,20; "C" item 10,30; "Go" button 90,90')).toBe('2 "B" item 10,10; 3 "B" item 10,20; 5 "C" item 10,30; 4 "Go" button 90,90');
    expect(m.get(1)).toBeUndefined();
    expect(m.known(1)).toBe(true);
    expect(m.known(6)).toBe(false);
    // A came back: it is A again, under its old number.
    expect(m.read('"A" item 10,10')).toBe('1 "A" item 10,10');
    // The same words as a different kind of thing are a different control.
    expect(m.read('"A" button 10,10')).toBe('6 "A" button 10,10');
    m.reset();
    expect(m.read('"Z" item 1,1')).toBe('1 "Z" item 1,1');
  });
  it("is how the model is told to aim, and the tool takes a number", () => {
    const told = buildSkyInstruction({ userName: "", memories: [], customInstructions: "", drive: true });
    expect(told).toMatch(/the first chat is the first item in the list of chats, never the search box or a button above it/);
    expect(told).toMatch(/SCROLL WHERE THE LIST IS[^]*positive goes down, negative goes up/);
    expect(told).toMatch(/To copy one message[^]*ctrl\+c[^]*clip read/);
    const act = skyTools(true)[0]!.functionDeclarations.find((t) => t.name === "act") as unknown as { description: string; parameters: { properties: Record<string, unknown> } };
    expect(act.parameters.properties["mark"]).toEqual({ type: "NUMBER" });
    expect(act.description).toMatch(/give its number in mark/);
    expect(act.description).not.toMatch(/SendKeys|\{ENTER\}/);
    // Only actions that go to a place take a number, and only a whole one.
    expect(parseAction({ action: "click", mark: 7, target: "", risk: "none" })?.mark).toBe(7);
    expect(parseAction({ action: "click", mark: "7", target: "", risk: "none" })?.mark).toBe(7);
    expect(parseAction({ action: "scroll", mark: 2, target: "", risk: "none" })?.mark).toBe(2);
    for (const bad of [0, -1, 1.5, 1e9, "x"]) expect(parseAction({ action: "click", mark: bad, target: "", risk: "none" })?.mark, String(bad)).toBeUndefined();
    expect(parseAction({ action: "key", keys: "enter", mark: 3, target: "", risk: "none" })?.mark).toBeUndefined();
    expect(parsePlan({ action: "click", mark: 1, target: "", risk: "none", then: [{ action: "type", mark: 2, text: "x", target: "", risk: "none" }] }).map((a) => a.mark)).toEqual([1, 2]);
    // The model cannot switch the check on or off itself.
    expect(parseAction({ action: "click", x: 1, y: 1, strict: true, target: "", risk: "none" })).not.toHaveProperty("strict");
  });
});

// The helper is one file with no exports: the pieces checked here are cut out of it and run as they are.
const cut = (from: string, to: string) => { const i = helper.indexOf(from), j = helper.indexOf(to, i); if (i < 0 || j < 0) throw new Error(`the helper no longer has: ${from}`); return helper.slice(i, j); };
const q = new Function("Buffer", `${cut("const q = (s) =>", "// Loaded once per PowerShell")}; return q;`)(Buffer) as (s: string) => string;
const keys = new Function("q", `${cut("const VK = {", "/** What a click really landed on")}; return { keyPlan, pressKeys };`)(q) as { keyPlan: (k: string) => { mods: number[]; vk: number; times: number }[] | null; pressKeys: (k: string) => string };
const pwsh = ["pwsh", process.env["SKY_TEST_PWSH"] ?? ""].find((p) => p && spawnSync(p, ["-NoProfile", "-Command", "1"], { encoding: "utf8" }).status === 0);

describe("the laptop helper's own code", () => {
  const TEXTS = ["plain words", "don’t", "‘quoted’ and “double”", "it's", "a 'b' c", "$env:USERPROFILE and $(Get-Date)", "back`tick `n", "semi; colon | pipe & amp", "line one\nline two\r\nline three", "తెలుగు సందేశం 😀", "'); Remove-Item x; ('", "’; Remove-Item x; ‘", "@'\nhere\n'@", "", "C:\\Users\\Deepak\\Desktop\\a b.txt", "100% {braces} (parens) [brackets]"];
  it("never puts text into PowerShell as a string it could end early", () => {
    for (const t of TEXTS) {
      const expr = q(t);
      // Either plain words in plain quotes, or base64 with nothing of the text left in the script at all.
      if (expr.startsWith("'")) { expect(expr, t).toBe(`'${t}'`); expect(t).toMatch(/^[\w .,:;\\/()@+=&%!?#[\]-]*$/); }
      else { expect(expr, t).toMatch(/^\(\[Text\.Encoding\]::UTF8\.GetString\(\[Convert\]::FromBase64String\('[A-Za-z0-9+/=]*'\)\)\)$/); expect(Buffer.from(/'([^']*)'/.exec(expr)![1]!, "base64").toString("utf8")).toBe(t); }
    }
    // Every curly quote PowerShell treats as a quote goes the base64 way.
    for (const ch of ["'", "\u2018", "\u2019", "\u201a", "\u201b", '"', "\u201c", "\u201d", "$", "`", "\n"]) expect(q(`a${ch}b`), JSON.stringify(ch)).toMatch(/^\(\[Text/);
  });
  it.skipIf(!pwsh)("gets every text through real PowerShell unchanged", () => {
    const script = `$o=@(${TEXTS.filter(Boolean).map(q).join(",")});[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(($o -join [char]0)))`;
    const out = execFileSync(pwsh!, ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8" }).trim();
    expect(Buffer.from(out, "base64").toString("utf8").split("\u0000")).toEqual(TEXTS.filter(Boolean));
  });
  it("presses known keys by their key codes, with the modifiers held", () => {
    expect(keys.keyPlan("^c")).toEqual([{ mods: [17], vk: 67, times: 1 }]);
    expect(keys.keyPlan("^+t")).toEqual([{ mods: [17, 16], vk: 84, times: 1 }]);
    expect(keys.keyPlan("%{F4}")).toEqual([{ mods: [18], vk: 115, times: 1 }]);
    expect(keys.keyPlan("#d")).toEqual([{ mods: [91], vk: 68, times: 1 }]);
    expect(keys.keyPlan("{ENTER}")).toEqual([{ mods: [], vk: 13, times: 1 }]);
    expect(keys.keyPlan("~")).toEqual([{ mods: [], vk: 13, times: 1 }]);
    expect(keys.keyPlan("{TAB 3}")).toEqual([{ mods: [], vk: 9, times: 3 }]);
    expect(keys.keyPlan("^a{DELETE}")).toEqual([{ mods: [17], vk: 65, times: 1 }, { mods: [], vk: 46, times: 1 }]);
    expect(keys.keyPlan("^{ESC}")).toEqual([{ mods: [17], vk: 27, times: 1 }]);
    expect(keys.keyPlan("{PGDN}{SPACE}{F12}")?.map((k) => k.vk)).toEqual([34, 32, 123]);
    expect(keys.keyPlan("^{+}")).toEqual([{ mods: [17, 16], vk: 187, times: 1 }]);
    expect(keys.keyPlan("^1")).toEqual([{ mods: [17], vk: 49, times: 1 }]);
    // Every written form in the list above is either pressed by key code or is plain text for SendKeys: nothing is dropped.
    for (const [, written] of KEYS.filter((k) => k[1])) {
      const plan = keys.keyPlan(written), ps = keys.pressKeys(written);
      if (plan) expect(ps, written).toBe(plan.map((k) => `[W]::Tap([int[]]@(${k.mods.join(",")}),${k.vk},${k.times});`).join(""));
      else expect(ps, written).toMatch(/^\[System\.Windows\.Forms\.SendKeys\]::SendWait\(/);
    }
    // What is not a key name is text, and goes the old way; a Windows-key press that cannot be made is said, not typed.
    expect(keys.keyPlan("C")).toBeNull();
    expect(keys.keyPlan("{NOPE}")).toBeNull();
    expect(keys.keyPlan("+(ab)")).toBeNull();
    expect(keys.pressKeys("Hello!")).toContain("SendWait");
    expect(() => keys.pressKeys("#{NOPE}")).toThrow(/could not be understood/);
  });
  it("sends its big setup once per PowerShell, and still sends it whole to a fresh one", () => {
    expect(helper).toMatch(/Buffer\.from\(ready \? script : WIN32 \+ script, "utf8"\)/);
    expect(helper).toMatch(/return psOnce\(WIN32 \+ script\);/);
    expect(helper).not.toMatch(/runScript\(WIN32 \+ script/);
  });
  it("keeps the same list of app links and files as the app", () => {
    for (const f of ["sky-act.cjs", "sky-keys.cjs", "sky-policy.cjs", "main.cjs", "preload.cjs", "overlay.html", "overlay-preload.cjs"]) expect((JSON.parse(readFileSync("desktop/package.json", "utf8")) as { build: { files: string[] } }).build.files, f).toContain(f);
  });
});

// ── The real helper file, run as the app runs it, with a stand-in for PowerShell ──────────────────────
// The stand-in keeps every script it is handed and answers the way Windows would for a made-up screen.
// So the helper's own JavaScript runs end to end (what it asks for, how it reads the answers, what it
// tells the model); the scripts it produced are then parsed by real PowerShell where that is installed.
import { fork, type ChildProcess } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync, readFileSync as read } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll } from "vitest";

const FAKE_SHELL = `#!/usr/bin/env node
const fs = require("fs"), rl = require("readline").createInterface({ input: process.stdin });
const T = String.fromCharCode(9);
const LIST = '"New chat" button 229,74; "Search or start a new chat" box 125,129; "Amma, see you at six" item 125,200; "Send" button 945,927';
rl.on("line", (line) => {
  const script = Buffer.from(line, "base64").toString("utf8");
  fs.appendFileSync(process.env.SKY_FAKE_LOG, JSON.stringify(script) + "\\n");
  // The first script a PowerShell gets also carries the helper's big setup; what it was asked for comes after it.
  const end = "$_.Exception.Message}};", cut = script.lastIndexOf(end);
  const body = cut >= 0 ? script.slice(cut + end.length) : script;
  let ok = "1", out = "Chats";
  if (/'NoSuchApp'/.test(body)) { ok = "0"; out = "No app called NoSuchApp was found on this computer."; }
  else if (/'HeldKey'/.test(body)) { ok = "0"; out = ["SKY-HELD", "Ctrl+Shift"].join(T); }
  else if (/'CutShort'/.test(body)) { ok = "0"; out = ["SKY-CUT", "3"].join(T); }
  else if (/SKY-GONE/.test(body) && /'Gone'/.test(body)) { ok = "0"; out = ["SKY-GONE", '"Ravi" (listitem)', "Ravi, Send"].join(T); }
  else if (/\\[U\\]::Aim/.test(body) && /Set-Clipboard/.test(body)) out = [/'Odd'/.test(body) ? "unknown" : /'Btn'/.test(body) ? "other" : "text", '"Type a message" (edit)', /'Btn'/.test(body) || /'Odd'/.test(body) ? "?" : "hello amma", "Chats"].join(T);
  else if (/Set-Clipboard/.test(body) && /Tap/.test(body)) out = ["text", '"Type a message" (edit)', "?", "Chats"].join(T);
  else if (/\\[U\\]::Aim/.test(body) && /'Elsewhere'/.test(body)) out = ["1610", "222", "else", '"Proceed to Buy" (button)', "Remove, Save for later", "Cart", "1920", "1080"].join(T);
  else if (/\\[U\\]::Aim/.test(body)) out = /'Gone'/.test(body) ? ["240", "216", "miss", '"Ravi" (listitem)', "Ravi, Send", "Chats", "1920", "1080"].join(T) : ["440", "80", "found", '"New chat" (button)', "", "Chats", "1920", "1080"].join(T);
  else if (/\\[W\\]::Info/.test(body)) out = ["Chats", "", LIST].join(T);
  else if (/\\[U\\]::Look/.test(body)) out = LIST;
  else if (/\\[W\\]::Fresh/.test(body) && /\\[string\\]\\$f/.test(body)) out = [/'whatsapp'/.test(body) ? "1" : /'ghost'/.test(body) ? "0" : "2", "Chats"].join(T);
  else if (/global:skyU/.test(body) && body.length < 40) out = "ok";
  else if (/GetFolderPath/.test(body) && /shell:Downloads/.test(body)) out = "";
  process.stdout.write(ok + Buffer.from(out, "utf8").toString("base64") + "\\n");
});
`;

const FREE = "$k=[W]::Clear(1500);if($k){throw ('SKY-HELD'+[char]9+$k)};";
describe("the laptop helper, run as the app runs it (PowerShell is a stand-in)", () => {
  let dir = "", child: ChildProcess, seq = 0;
  const waits = new Map<number, (m: Record<string, unknown>) => void>();
  const ask = (msg: Record<string, unknown>) => new Promise<Record<string, unknown>>((done) => { const id = ++seq; waits.set(id, done); child.send({ kind: "sky", id, ...msg }); });
  const act = (action: Record<string, unknown>) => ask({ op: "act", action, own: [7, 8] });
  const scripts = () => read(path.join(dir, "scripts.log"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as string);
  const last = () => scripts().at(-1)!;

  beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), "sky-helper-"));
    const shell = path.join(dir, "fake-powershell.cjs");
    writeFileSync(shell, FAKE_SHELL); chmodSync(shell, 0o755);
    // The helper as written, told it is on Windows so it builds everything a laptop would be sent.
    const src = helper.replace('const isWin = process.platform === "win32";', "const isWin = true;").replace("const PORT = 47821;", "const PORT = 0;");
    expect(src).not.toBe(helper);
    writeFileSync(path.join(dir, "helper.mjs"), src);
    writeFileSync(path.join(dir, "scripts.log"), "");
    child = fork(path.join(dir, "helper.mjs"), [], { stdio: "ignore", env: { ...process.env, HOME: dir, USERPROFILE: dir, AURA_COMPANION_SHELL: shell, SKY_FAKE_LOG: path.join(dir, "scripts.log") } });
    child.on("message", (m) => { const r = m as Record<string, unknown>; waits.get(r["id"] as number)?.(r); waits.delete(r["id"] as number); });
    expect(await ask({ op: "status" })).toMatchObject({ ok: true, names: "ok", shell: "" });
  }, 30_000);
  afterAll(() => { child?.kill(); rmSync(dir, { recursive: true, force: true }); });

  it("sends the mouse-and-windows code to PowerShell once, then only the step itself", async () => {
    const first = scripts()[0]!;
    expect(first.length).toBeGreaterThan(20_000);
    expect(first).toContain("public class W{");
    expect(first).toContain("public class U{");
    await act({ type: "key", keys: "^s" });
    expect(last().length).toBeLessThan(600);
    expect(last()).not.toContain("public class W{");
  });
  it("clicks where Windows says the named control is, and says what it landed on", async () => {
    const r = await act({ type: "click", nx: 0.1, ny: 0.2, target: "New chat", glide: 200 });
    expect(r).toMatchObject({ ok: true, result: 'clicked "New chat" (button), found by its name; window in front: "Chats"', at: { nx: 440 / 1920, ny: 80 / 1080 } });
    expect(last()).toMatch(/\[U\]::Aim\(0\.1,0\.2,'New chat',\[long\[\]\]@\(7,8\)\)/);
    expect(last()).toMatch(/\[W\]::Glide\(\[int\]\$t\[0\],\[int\]\$t\[1\],200\);Start-Sleep -m 20;\[W\]::Press\(2,4,1\)/);
    expect((await act({ type: "double_click", nx: 0.1, ny: 0.2 })).result).toMatch(/^double-clicked/);
    expect(last()).toMatch(/\[W\]::Press\(2,4,2\)/);
    expect(last()).toMatch(/\[W\]::Press\(8,16,1\)|Press\(2,4,2\)/);
  });
  it("presses nothing when the spot is on one control and the name given belongs to another", async () => {
    const r = await act({ type: "click", nx: 0.84, ny: 0.2, target: "Elsewhere" });
    expect(r).toMatchObject({ ok: false });
    expect(String(r["error"])).toMatch(/^Nothing was pressed: that spot is on "Proceed to Buy" \(button\), and "Elsewhere" is somewhere else on the screen\. Act on the one you mean by its number/);
    // The press sits behind the check: Windows' answer decides, not the script's order.
    expect(last()).toMatch(/if\(\$t\[2\] -ne 'else'\)\{\[W\]::Glide/);
  });
  it("presses nothing when a control chosen from the list is no longer there", async () => {
    // Not strict: the spot is pressed anyway and the miss is said. Strict: nothing is pressed.
    const loose = await act({ type: "click", nx: 0.1, ny: 0.2, target: "Gone" });
    expect(loose).toMatchObject({ ok: true });
    expect(String(loose["result"])).toMatch(/nothing called "Gone" is there/);
    expect(last()).not.toMatch(/if\(\$t\[2\] -ne 'miss'\)/);
    const strict = await act({ type: "click", nx: 0.1, ny: 0.2, target: "Gone", strict: true });
    expect(strict).toMatchObject({ ok: false });
    expect(String(strict["error"])).toMatch(/"Gone" is not at that place any more, so nothing was pressed \("Ravi" \(listitem\) is there now\)\. Controls nearby: Ravi, Send\./);
    expect(last()).toMatch(/if\(\$t\[2\] -ne 'miss' -and \$t\[2\] -ne 'else'\)\{\[W\]::Glide/);
    const typed = await act({ type: "type", text: "hi", nx: 0.1, ny: 0.2, target: "Gone", strict: true });
    expect(typed).toMatchObject({ ok: false });
    expect(String(typed["error"])).toMatch(/so nothing was typed \("Ravi" \(listitem\) is there now\)/);
  });
  it("types a short line as its own characters, into the box it clicked first, and leaves the clipboard alone", async () => {
    const r = await act({ type: "type", text: "hello amma", nx: 0.3, ny: 0.9, target: "Type a message", keys: "{ENTER}", clear: true, glide: 90 });
    expect(r["result"]).toBe('typed 10 chars into "Type a message" (edit), then pressed {ENTER}; the field shows the text; window in front: "Chats"');
    const s = last();
    // In order: aim and click the box, check it is no password box, select what it holds, paste, read the box, press Enter.
    const order = ["[U]::Aim(0.3,0.9,'Type a message'", "[W]::Press(2,4,1)", "$f=", "throw 'SKY-SECRET'", "[W]::Tap([int[]]@(17),65,1)", "$n=[W]::Text('hello amma',15)", "if($n -lt 0){", "Set-Clipboard -Value 'hello amma'", "[W]::Tap([int[]]@(17),86,1)", "throw ('SKY-CUT'", "$g=", "[W]::Tap([int[]]@(),13,1)", "if($put -and $old)"];
    let at = -1;
    for (const piece of order) { const i = s.indexOf(piece, at + 1); expect(i, piece).toBeGreaterThan(at); at = i; }
    expect(s).not.toContain("SendKeys");
    // The paste is only the way out when Windows takes no typed character; then what the clipboard held is put back.
    expect(s.startsWith(FREE + "$old=$null;$put=$false;")).toBe(true);
    expect(s).toMatch(/if\(\$put -and \$old\)\{Start-Sleep -m 350;try\{Set-Clipboard -Value \$old\}catch\{\}\};\$r$/);
  });
  it("says plainly when the user was holding a key or typing was cut short, and presses nothing more", async () => {
    const held = await act({ type: "type", text: "HeldKey" });
    expect(held).toMatchObject({ ok: false });
    expect(String(held["error"])).toMatch(/^The user is holding Ctrl\+Shift, so nothing was pressed/);
    const cut = await act({ type: "type", text: "CutShort" });
    expect(String(cut["error"])).toMatch(/^Typing stopped after 3 of 8 characters/);
  });
  it("draws a whole path in one native call and always releases the held button", async () => {
    const r = await act({ type: "stroke", points: [0.2, 0.3, 0.25, 0.35, 0.3, 0.3], glide: 35 });
    expect(r["ok"]).toBe(true);
    expect(last()).toContain("[W]::GlideTo(0.25,0.35,20)");
    expect(last()).toContain("finally{if($dn){[W]::Hold(4)}}");
    const count = scripts().length;
    expect(await act({ type: "stroke", points: [0.1, 0.2, 2, 0.3] })).toMatchObject({ ok: false });
    expect(scripts().length).toBe(count);
  });
  it("uses a shorter character interval for fast travel while still checking focus and the typed field", async () => {
    const r = await act({ type: "type", text: "hello amma", nx: 0.3, ny: 0.9, target: "Type a message", glide: 35 });
    expect(r["result"]).toContain("the field shows the text");
    expect(last()).toContain("[W]::Text('hello amma',1)");
    expect(last()).toContain("throw 'SKY-SECRET'");
    expect(last()).toContain("$g=");
    await act({ type: "type", text: "hello amma", nx: 0.3, ny: 0.9, target: "Type a message", glide: 140 });
    expect(last()).toContain("[W]::Text('hello amma',15)");
  });
  it("pastes long or many-lined text, and puts back what the clipboard held", async () => {
    const long = "x".repeat(121);
    await act({ type: "type", text: long });
    expect(last()).not.toContain("[W]::Text(");
    expect(last()).toContain(`try{$old=Get-Clipboard -Raw}catch{};Set-Clipboard -Value '${long}'`);
    await act({ type: "type", text: "one\ntwo" });
    expect(last()).not.toContain("[W]::Text(");
    await act({ type: "type", text: "x".repeat(120) });
    expect(last()).toContain("[W]::Text(");
  });
  it("waits for the user to let go of Ctrl, Shift, Alt or the Windows key before anything is pressed", async () => {
    for (const a of [{ type: "click", nx: 0.5, ny: 0.5 }, { type: "type", text: "hi" }, { type: "key", keys: "^c" }, { type: "scroll", amount: 2 }, { type: "drag", nx: 0.1, ny: 0.1, nx2: 0.2, ny2: 0.2 }]) {
      await act(a);
      expect(last().startsWith(FREE), a.type).toBe(true);
    }
    // Looking and reading press nothing, so they never wait.
    await act({ type: "look" });
    expect(last()).not.toContain("[W]::Clear");
    // A drag never leaves the button down.
    await act({ type: "drag", nx: 0.1, ny: 0.1, nx2: 0.2, ny2: 0.2 });
    expect(last()).toMatch(/\$dn=\$false;try\{.*\[W\]::Hold\(2\);\$dn=\$true;.*\[W\]::Hold\(4\);\$dn=\$false\}finally\{if\(\$dn\)\{\[W\]::Hold\(4\)\}\}$/);
  });
  it("does not call a paste a failure because Windows was slow to say where the keyboard is", async () => {
    const unknown = String((await act({ type: "type", text: "hi", nx: 0.3, ny: 0.9, target: "Odd" }))["result"]);
    expect(unknown).toMatch(/^typed 2 chars; Windows did not say which box took them/);
    expect(unknown).not.toMatch(/was not in a text box|type again/);
    const other = String((await act({ type: "type", text: "hi", nx: 0.3, ny: 0.9, target: "Btn" }))["result"]);
    expect(other).toMatch(/the keyboard was not in a text box/);
  });
  it("carries text with curly quotes, dollar signs and new lines without any of it reaching the script as code", async () => {
    const text = "don’t worry — it’s $HOME `n\nsecond 'line'; Remove-Item x";
    await act({ type: "type", text });
    const s = last();
    for (const piece of ["don’t", "Remove-Item", "$HOME", "second"]) expect(s, piece).not.toContain(piece);
    const b64 = /Set-Clipboard -Value \(\[Text\.Encoding\]::UTF8\.GetString\(\[Convert\]::FromBase64String\('([A-Za-z0-9+/=]+)'\)\)\)/.exec(s)?.[1];
    expect(Buffer.from(b64 ?? "", "base64").toString("utf8")).toBe(text);
    await act({ type: "clip", op: "write", text: "it’s" });
    expect(last()).not.toContain("it’s");
    await act({ type: "click", nx: 0.5, ny: 0.5, target: "Ravi’s chat" });
    expect(last()).not.toContain("Ravi’s");
  });
  it("presses keys by key code, the Windows key included", async () => {
    expect((await act({ type: "key", keys: "^c" }))["result"]).toBe('pressed ^c; window in front: "Chats"');
    expect(last()).toBe(FREE + "[W]::Away([long[]]@(7,8));[W]::Tap([int[]]@(17),67,1);Start-Sleep -m 60;[W]::Title()");
    await act({ type: "key", keys: "#d" });
    expect(last()).toContain("[W]::Tap([int[]]@(91),68,1);");
    await act({ type: "key", keys: "^a^c" });
    expect(last()).toContain("[W]::Tap([int[]]@(17),65,1);[W]::Tap([int[]]@(17),67,1);");
    await act({ type: "key", keys: "Hello" });
    expect(last()).toContain("SendKeys]::SendWait('Hello')");
  });
  it("scrolls where it was told, or over the window in front, a few notches at a time", async () => {
    expect((await act({ type: "scroll", nx: 0.2, ny: 0.4, amount: 7 }))["result"]).toBe("scrolled down 7 notches");
    expect(last()).toBe(FREE + "[W]::GlideTo(0.2,0.4,120);Start-Sleep -m 40;[W]::Wheel(3);Start-Sleep -m 35;[W]::Wheel(3);Start-Sleep -m 35;[W]::Wheel(1)");
    expect((await act({ type: "scroll", amount: -1 }))["result"]).toBe("scrolled up 1 notch");
    expect(last()).toBe(FREE + "$m=[W]::Mid([W]::Front([long[]]@(7,8)));[W]::Glide($m[0],$m[1],120);Start-Sleep -m 40;[W]::Wheel(-1)");
  });
  it("says whether an app opened a new window, was already open, or showed nothing", async () => {
    expect((await act({ type: "open_app", app: "notepad" }))["result"]).toBe('opened notepad; its window is in front: "Chats"');
    expect((await act({ type: "open_app", app: "whatsapp" }))["result"]).toBe('whatsapp was already open; its window is in front: "Chats"');
    expect(String((await act({ type: "open_app", app: "ghost" }))["result"])).toMatch(/^started ghost; no window of it was seen yet/);
    // A window with the app's name in its title is brought forward when nothing new appeared.
    expect(last()).toMatch(/if\(\$f -eq 0\)\{\$h=\[W\]::Find\('ghost',\[long\[\]\]@\(7,8\)\)/);
    expect(await act({ type: "open_app", app: "NoSuchApp" })).toMatchObject({ ok: false, error: "No app called NoSuchApp was found on this computer." });
  });
  it("lists the controls with their kinds for the app's look after each step", async () => {
    const scan = await act({ type: "scan" });
    expect(scan).toMatchObject({ ok: true, front: "Chats", dialog: false });
    expect(String(scan["result"])).toMatch(/^"New chat" button 229,74; "Search or start a new chat" box 125,129; "Amma, see you at six" item 125,200/);
    expect(last()).toContain("[U]::Look($h,[W]::Pops($h,[long[]]@(7,8)),240)");
  });
  it.skipIf(!pwsh)("produces only scripts that real PowerShell can parse", () => {
    const all = scripts();
    expect(all.length).toBeGreaterThan(20);
    const file = path.join(dir, "all.json");
    writeFileSync(file, JSON.stringify(all));
    const out = execFileSync(pwsh!, ["-NoProfile", "-NonInteractive", "-Command", `$bad=0;$i=0;foreach($s in (Get-Content -Raw '${file}' | ConvertFrom-Json)){$e=$null;$t=$null;[void][System.Management.Automation.Language.Parser]::ParseInput($s,[ref]$t,[ref]$e);if($e.Count -gt 0){$bad++;Write-Output ("script "+$i+": "+$e[0].Message+" :: "+$s.Substring([Math]::Max(0,$s.Length-200)))};$i++};Write-Output ("parsed "+$i+" bad "+$bad)`], { encoding: "utf8" }).trim();
    expect(out).toBe(`parsed ${all.length} bad 0`);
  });
});

describe("the helper's C#, compiled and run against a made-up chat app", () => {
  const mono = spawnSync("mcs", ["--version"], { encoding: "utf8" }).status === 0 && spawnSync("mono", ["--version"], { encoding: "utf8" }).status === 0;
  it.skipIf(!mono)("aims clicks, lists controls and moves the pointer as the checks in desktop/aimtest say", () => {
    const r = spawnSync("node", ["desktop/aimtest.mjs"], { encoding: "utf8" });
    expect(r.stdout).toContain("ALL PASS");
    expect(r.stdout).not.toMatch(/^FAIL/m);
    expect(r.status).toBe(0);
  });
});
