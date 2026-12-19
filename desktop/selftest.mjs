// Runs on the Windows build machine before the installer is published: starts the helper the way the
// app does and makes it really move the mouse, open Notepad and type. Writes what happened to a report.
import { fork, execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const lines = [];
const note = (name, ok, detail = "") => { lines.push(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${String(detail).replace(/\s+/g, " ").slice(0, 300)})` : ""}`); console.log(lines[lines.length - 1]); };
const ps = (script) => { try { return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8", windowsHide: true }).trim(); } catch (e) { return `ERROR ${e.message}`; } };
const child = fork(fileURLToPath(new URL("./aura-companion.mjs", import.meta.url)), [], { stdio: "ignore" });
let seq = 0; const waits = new Map();
child.on("message", (m) => { waits.get(m.id)?.(m); waits.delete(m.id); });
const ask = (msg) => new Promise((done) => { const id = ++seq; waits.set(id, done); setTimeout(() => { if (waits.delete(id)) done({ ok: false, error: "no answer in 60s" }); }, 60000); child.send({ kind: "sky", id, ...msg }); });
const act = (action) => ask({ op: "act", action, own: [] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const step = async (name, action) => { const t = Date.now(); const r = await act(action); note(name, r.ok, `${r.ok ? r.result : r.error}; ${Date.now() - t} ms`); return r; };

try {
  const t = Date.now();
  const status = await ask({ op: "status" });
  note("helper answers and PowerShell starts", status.ok && !status.shell, `${status.shell || status.error || "ready"}; ${Date.now() - t} ms`);
  note("clicks can be aimed by a control's name", status.names === "ok", status.names);

  await step("move the pointer", { type: "click", nx: 0.5, ny: 0.5 });
  const pos = ps("Add-Type -AssemblyName System.Windows.Forms;$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds;$p=[System.Windows.Forms.Cursor]::Position;\"$($p.X),$($p.Y),$($b.Width),$($b.Height)\"").split(",").map(Number);
  note("pointer is at the middle of the screen", Math.abs(pos[0] - pos[2] / 2) < 8 && Math.abs(pos[1] - pos[3] / 2) < 8, pos.join(","));

  await step("open Notepad", { type: "open_app", app: "notepad" });
  await sleep(1500);
  const running = ps("(Get-Process notepad -ErrorAction SilentlyContinue | Measure-Object).Count");
  note("Notepad is running", Number(running) > 0, running);

  const text = "sky cloud self test 1234";
  await step("type into Notepad", { type: "type", text });
  await sleep(500);
  ps("Set-Clipboard -Value 'nothing'");
  await step("select all", { type: "key", keys: "^a" });
  await step("copy", { type: "key", keys: "^c" });
  await sleep(500);
  const copied = ps("Get-Clipboard -Raw");
  note("the typed text is in Notepad", copied.trim() === text, copied);

  // The spot given is the middle of the screen, nowhere near the menu: the name is what must find it.
  const menu = await step("click the File menu by its name", { type: "click", nx: 0.5, ny: 0.5, target: "File" });
  note("the click landed on File", menu.ok && /"File/i.test(menu.result || "") && !!menu.at, `${menu.result}; at ${JSON.stringify(menu.at)}`);
  await step("close the menu", { type: "key", keys: "{ESC}" });
  // What the next step is aimed from: the controls Windows says are on the screen, by name and position.
  const seen = await step("read the controls on the screen", { type: "look" });
  note("the list names Notepad's menus with positions", seen.ok && /"File" \d+,\d+/.test(seen.result || ""), seen.result);
  // A click that travels: the pointer must arrive, and take roughly the time asked for.
  const t3 = Date.now();
  const far = await act({ type: "click", nx: 0.9, ny: 0.9, glide: 300 });
  const took = Date.now() - t3;
  const end = ps("Add-Type -AssemblyName System.Windows.Forms;$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds;$p=[System.Windows.Forms.Cursor]::Position;\"$($p.X),$($p.Y),$($b.Width),$($b.Height)\"").split(",").map(Number);
  note("the pointer travels to a click and arrives", far.ok && Math.abs(end[0] - end[2] * 0.9) < 8 && Math.abs(end[1] - end[3] * 0.9) < 8 && took >= 250 && took < 2500, `${end.join(",")}; ${took} ms`);
  await step("click back into Notepad", { type: "click", nx: 0.5, ny: 0.5, glide: 90 });
  const combo = await step("type and press keys in one step", { type: "type", text: " again", keys: "^a" });
  note("each result names the window in front", /window in front: ".+"/.test(combo.result || ""), combo.result);
  // Typing into a box given by its place: the box is clicked first, what it held is replaced, and the result says the text arrived.
  const boxed = await step("type into a box by its place, replacing what it held", { type: "type", text: "fresh line 77", nx: 0.5, ny: 0.5, clear: true, glide: 90 });
  note("the result says where the text went", /typed 13 chars/.test(boxed.result || ""), boxed.result);
  const words = await step("read the window's words", { type: "read" });
  note("the words read back hold the new text and not the replaced one", /fresh line 77/.test(words.result || "") && !/self test 1234/.test(words.result || ""), words.result);
  const scan = await act({ type: "scan" });
  note("the window in front is named", scan.ok && typeof scan.front === "string" && scan.front.length > 0, `${scan.front}; dialog ${scan.dialog}`);
  const link = await act({ type: "open_url", url: "file:///c:/windows/win.ini" });
  note("a link that is not on the list is refused", !link.ok, link.error || link.result);
  await step("scroll", { type: "scroll", amount: 2 });
  await step("open a folder by name", { type: "open_app", app: "Downloads" });
  const missing = await act({ type: "open_app", app: "no-such-app-zzzz" });
  note("a missing app is reported, not silently ignored", !missing.ok && /No app called/.test(missing.error || ""), missing.error || missing.result);
  const t2 = Date.now();
  await act({ type: "wait", ms: 0 }); await act({ type: "key", keys: "{F15}" });
  note("a warm action is quick", Date.now() - t2 < 1500, `${Date.now() - t2} ms`);
} catch (e) {
  note("self test ran to the end", false, e.message);
}
ps("Get-Process notepad -ErrorAction SilentlyContinue | Stop-Process -Force");
writeFileSync("Aura-selftest.txt", [`AURA desktop helper self test, ${new Date().toISOString()}, commit ${process.env.GITHUB_SHA || "local"}`, ...lines].join("\n") + "\n");
child.disconnect();
process.exit(lines.some((l) => l.startsWith("FAIL")) ? 1 : 0);
