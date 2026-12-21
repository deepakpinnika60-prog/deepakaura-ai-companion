// Runs on the Windows build machine before the installer is published: starts the helper the way the
// app does and makes it really move the mouse, open Notepad and type. Writes what happened to a report.
import { fork, execFileSync, spawn } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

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
  note("the list names Notepad's menus with their kind and position", seen.ok && /"File" [a-z]+ \d+,\d+/.test(seen.result || ""), seen.result);
  // A control chosen from that list that is not there (the screen moved on): nothing is pressed, and that is said.
  const gone = await act({ type: "click", nx: 0.5, ny: 0.5, target: "zz-no-such-control-zz", strict: true });
  note("a listed control that is gone is not clicked blindly", !gone.ok && /not at that place any more/.test(gone.error || ""), gone.error || gone.result);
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
  // Text the way people and AI write it: curly quotes, a dollar sign, a second line. It must arrive unchanged.
  const fancy = "it’s a ‘test’ of $HOME & “quotes”\nsecond line 55";
  const curly = await step("type text with curly quotes and a second line", { type: "type", text: fancy, nx: 0.5, ny: 0.5, clear: true, glide: 90 });
  ps("Set-Clipboard -Value 'nothing'");
  await act({ type: "key", keys: "^a" }); await act({ type: "key", keys: "^c" });
  await sleep(400);
  const got = ps("[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes((Get-Clipboard -Raw)))");
  const arrived = Buffer.from(got, "base64").toString("utf8").replace(/\r\n/g, "\n").trim();
  note("curly quotes, signs and a second line arrive exactly as given", curly.ok && arrived === fancy, `${curly.result || curly.error}; read back ${JSON.stringify(arrived)}`);
  await step("put the earlier text back", { type: "type", text: "fresh line 77", nx: 0.5, ny: 0.5, clear: true, glide: 90 });
  // A short line is typed as its own characters: whatever the user had copied is still on the clipboard afterwards.
  ps("Set-Clipboard -Value 'keep me 42'");
  const short = await step("type a short line", { type: "type", text: " tail 9", nx: 0.5, ny: 0.5, glide: 90 });
  await sleep(300);
  note("typing a short line leaves the clipboard alone", short.ok && ps("Get-Clipboard -Raw").trim() === "keep me 42", `${short.result || short.error}; clipboard ${ps("Get-Clipboard -Raw").trim().slice(0, 40)}`);
  // Long text is pasted, and what the clipboard held is put back.
  const pasted = await step("paste a long text", { type: "type", text: "long text ".repeat(20), nx: 0.5, ny: 0.5, clear: true, glide: 90 });
  await sleep(700);
  note("pasting long text puts back what the clipboard held", pasted.ok && ps("Get-Clipboard -Raw").trim() === "keep me 42", `${pasted.result || pasted.error}; clipboard ${ps("Get-Clipboard -Raw").trim().slice(0, 40)}`);
  // A right-click menu is a window of its own on top of the app: its choices must be in the list, marked as on top.
  await step("open the right-click menu", { type: "right_click", nx: 0.5, ny: 0.5, glide: 90 });
  await sleep(500);
  const popup = await step("read the controls with a menu open", { type: "look" });
  note("an open menu's choices are listed and marked as on top", popup.ok && /" menu \d+,\d+ top/.test(popup.result || ""), (popup.result || popup.error || "").slice(0, 300));
  await step("close the menu", { type: "key", keys: "{ESC}" });
  await step("put the earlier text back again", { type: "type", text: "fresh line 77", nx: 0.5, ny: 0.5, clear: true, glide: 90 });
  const words = await step("read the window's words", { type: "read" });
  note("the words read back hold the new text and not the replaced one", /fresh line 77/.test(words.result || "") && !/self test 1234/.test(words.result || ""), words.result);
  const scan = await act({ type: "scan" });
  note("the window in front is named", scan.ok && typeof scan.front === "string" && scan.front.length > 0, `${scan.front}; dialog ${scan.dialog}`);
  const link = await act({ type: "open_url", url: "file:///c:/windows/win.ini" });
  note("a link that is not on the list is refused", !link.ok, link.error || link.result);
  // The laptop's own tools: files with no window, a command and its output, the clipboard, window layout.
  const dir = `Desktop/sky-selftest-${Date.now()}`;
  await step("make a folder on the Desktop", { type: "files", op: "mkdir", path: dir });
  const wrote = await step("write a file", { type: "files", op: "write", path: `${dir}/hello.txt`, text: "first version\n" });
  note("the file was made where the Desktop really is", wrote.ok && /made .+hello\.txt/.test(wrote.result || ""), wrote.result || wrote.error);
  const again = await step("write the file again", { type: "files", op: "write", path: `${dir}/hello.txt`, text: "second version 4321\n" });
  note("the earlier version went to the Recycle Bin", again.ok && /Recycle Bin/.test(again.result || ""), again.result || again.error);
  const back = await step("read the file", { type: "files", op: "read", path: `${dir}/hello.txt` });
  note("the file reads back as written", back.ok && /second version 4321/.test(back.result || ""), back.result || back.error);
  await step("copy the file", { type: "files", op: "copy", path: `${dir}/hello.txt`, to: `${dir}/copy.txt` });
  const clash = await act({ type: "files", op: "copy", path: `${dir}/hello.txt`, to: `${dir}/copy.txt` });
  note("nothing is ever written over by a copy", !clash.ok && /already there/.test(clash.error || ""), clash.error || clash.result);
  await step("rename the copy", { type: "files", op: "move", path: `${dir}/copy.txt`, to: `${dir}/renamed.txt` });
  const listed = await step("list the folder", { type: "files", op: "list", path: dir });
  note("the list shows both files with sizes and dates", listed.ok && /hello\.txt/.test(listed.result || "") && /renamed\.txt/.test(listed.result || "") && /\d{4}-\d\d-\d\d/.test(listed.result || ""), listed.result);
  const found = await step("find a file by part of its name", { type: "files", op: "find", text: "renamed", path: dir });
  note("the search finds it", found.ok && /renamed\.txt/.test(found.result || ""), found.result);
  const zipped = await step("zip the folder", { type: "files", op: "zip", path: dir, to: `${dir}-zip` });
  note("the zip was made", zipped.ok && /\.zip/.test(zipped.result || ""), zipped.result || zipped.error);
  const secret = await act({ type: "files", op: "read", path: "Home/.ssh/id_rsa" });
  note("a key file is refused", !secret.ok && /left alone/.test(secret.error || ""), secret.error || secret.result);
  const system = await act({ type: "files", op: "list", path: "C:\\Windows\\System32" });
  note("Windows' own folders are refused", !system.ok && /left alone/.test(system.error || ""), system.error || system.result);
  const ran = await step("run a command", { type: "run", op: "run", cmd: "echo sky-run-ok && cd", cwd: dir, secs: 20 });
  note("the command's output and exit code come back, from the right folder", ran.ok && /^exit code 0/.test(ran.result || "") && /sky-run-ok/.test(ran.result || "") && /sky-selftest/.test(ran.result || ""), ran.result || ran.error);
  const failed = await step("run a command that fails", { type: "run", op: "run", cmd: "no-such-program-zzzz", cwd: dir, secs: 20 });
  note("a failing command reports its exit code and what it said", failed.ok && /^exit code [1-9]/.test(failed.result || ""), failed.result || failed.error);
  const slow = await step("start a command that keeps running", { type: "run", op: "start", cmd: "ping -n 30 127.0.0.1", cwd: dir });
  const id = /j\d+/.exec(slow.result || "")?.[0];
  note("a long-running command is left running and named", slow.ok && !!id, slow.result || slow.error);
  const stopped = await step("stop it", { type: "run", op: "stop", text: id });
  note("the command was stopped", stopped.ok && /stopped/.test(stopped.result || ""), stopped.result || stopped.error);
  await step("copy text to the clipboard", { type: "clip", op: "write", text: "sky clip 9876 తెలుగు" });
  const clip = await step("read the clipboard", { type: "clip", op: "read" });
  note("the clipboard holds the text, non-English letters included", clip.ok && (clip.result || "").trim() === "sky clip 9876 తెలుగు", clip.result || clip.error);
  const wins = await step("list the open windows", { type: "window", op: "list" });
  note("Notepad is in the list of windows", wins.ok && /notepad/i.test(wins.result || ""), wins.result);
  const left = await step("put Notepad on the left half", { type: "window", op: "left", app: "Notepad" });
  const rect = ps("Add-Type @'\nusing System;using System.Runtime.InteropServices;public class SR{[StructLayout(LayoutKind.Sequential)]public struct R{public int l;public int t;public int r;public int b;}[DllImport(\"user32.dll\")]public static extern bool GetWindowRect(IntPtr h,out R r);[DllImport(\"user32.dll\")]public static extern IntPtr GetForegroundWindow();}\n'@;Add-Type -AssemblyName System.Windows.Forms;$r=New-Object SR+R;[void][SR]::GetWindowRect([SR]::GetForegroundWindow(),[ref]$r);$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds;\"$($r.l),$($r.r),$($b.Width)\"").split(",").map(Number);
  note("the window really sits on the left half", left.ok && rect[0] < rect[2] * 0.1 && Math.abs(rect[1] - rect[2] / 2) < rect[2] * 0.1, `${left.result || left.error}; ${rect.join(",")}`);
  const maxed = await step("maximize Notepad", { type: "window", op: "maximize", app: "Notepad" });
  note("the window was maximized by its title", maxed.ok && /maximized/.test(maxed.result || ""), maxed.result || maxed.error);
  const nowin = await act({ type: "window", op: "focus", app: "no-such-window-zzzz" });
  note("a missing window is reported with the ones that are open", !nowin.ok && /Open windows:/.test(nowin.error || ""), nowin.error || nowin.result);
  const bin = await step("move the folder to the Recycle Bin", { type: "files", op: "delete", path: dir });
  note("the folder went to the Recycle Bin", bin.ok && /Recycle Bin/.test(bin.result || ""), bin.result || bin.error);
  await act({ type: "files", op: "delete", path: `${dir}-zip.zip` });
  const main = await act({ type: "files", op: "delete", path: "Desktop" });
  note("a main folder is never deleted", !main.ok && /main folders/.test(main.error || ""), main.error || main.result);
  const wheel = await step("scroll", { type: "scroll", amount: 2 });
  note("scrolling says which way and how far", wheel.ok && wheel.result === "scrolled down 2 notches", wheel.result || wheel.error);
  const again2 = await step("open Notepad when it is already open", { type: "open_app", app: "notepad" });
  note("opening an app that is open says its window is in front", again2.ok && /window is in front/.test(again2.result || ""), again2.result || again2.error);
  await step("open a folder by name", { type: "open_app", app: "Downloads" });
  const missing = await act({ type: "open_app", app: "no-such-app-zzzz" });
  note("a missing app is reported, not silently ignored", !missing.ok && /No app called/.test(missing.error || ""), missing.error || missing.result);
  const t2 = Date.now();
  await act({ type: "wait", ms: 0 }); await act({ type: "key", keys: "{F15}" });
  note("a warm action is quick", Date.now() - t2 < 1500, `${Date.now() - t2} ms`);
  // The app's own rules, as packed into this build: what runs, what waits for the user, what never runs.
  const policy = createRequire(import.meta.url)("./sky-policy.cjs"), { cleanAction } = createRequire(import.meta.url)("./sky-act.cjs");
  const level = (raw) => { const a = cleanAction(raw); return a ? policy.judge(a).level : "refuse"; };
  note("the app runs everyday steps without asking", level({ type: "run", op: "run", cmd: "python app.py" }) === "run" && level({ type: "click", nx: 0.5, ny: 0.5, target: "Save" }) === "run");
  note("the app wants the user's yes before sending, paying, deleting, installing", ["Send", "Pay now", "Delete", "Install"].every((t) => level({ type: "click", nx: 0.5, ny: 0.5, target: t }) === "review") && level({ type: "run", op: "run", cmd: "pip install x" }) === "review");
  note("the app never runs ruinous commands or touches key files", level({ type: "run", op: "run", cmd: "format c:" }) === "refuse" && level({ type: "files", op: "read", path: "Home/.ssh/id_rsa" }) === "refuse" && level({ type: "shell", cmd: "dir" }) === "refuse");
  const grants = new policy.Grants(), risky = cleanAction({ type: "run", op: "run", cmd: "del a.txt" });
  grants.issue(risky, 1000);
  note("the app reads keys however they are said", cleanAction({ type: "key", keys: "Ctrl + C" }).keys === "^c" && level({ type: "key", keys: "shift+delete" }) === "review" && level({ type: "key", keys: "win+r" }) === "review" && level({ type: "key", keys: "win+d" }) === "run");
  note("an approval is for one exact step, works once and expires", !grants.take(cleanAction({ type: "run", op: "run", cmd: "del b.txt" }), 1100) && grants.take(risky, 1200) && !grants.take(risky, 1300) && (grants.issue(risky, 2000), !grants.take(risky, 2000 + policy.GRANT_MS + 1)));
  const bulk = `${dir}/bulk`;
  await step("make organization fixture", { type: "files", op: "mkdir", path: bulk });
  await step("write image fixture", { type: "files", op: "write", path: `${bulk}/picture.png`, text: "sample image bytes" });
  await step("write document fixture", { type: "files", op: "write", path: `${bulk}/notes.pdf`, text: "sample document bytes" });
  const preview = await step("preview bulk organization", { type: "files", op: "organize", path: bulk });
  const untouched = await act({ type: "files", op: "info", path: `${bulk}/picture.png` });
  note("preview does not move any file", preview.ok && /organization preview: 2/.test(preview.result || "") && untouched.ok);
  const sorted = await step("apply bulk organization", { type: "files", op: "organize", path: bulk, to: bulk });
  const image = await act({ type: "files", op: "read", path: `${bulk}/Images/picture.png` });
  const document = await act({ type: "files", op: "read", path: `${bulk}/Documents/notes.pdf` });
  note("bulk organization verifies both actual file contents", sorted.ok && /organization verified: 2 moved/.test(sorted.result || "") && image.result === "sample image bytes" && document.result === "sample document bytes");
  await step("make collision source", { type: "files", op: "write", path: `${bulk}/notes.pdf`, text: "new bytes" });
  const collision = await act({ type: "files", op: "organize", path: bulk, to: bulk });
  note("organization leaves an existing destination intact", /1 skipped/.test(collision.result || "") && (await act({ type: "files", op: "read", path: `${bulk}/Documents/notes.pdf` })).result === "sample document bytes");
  await step("recycle organization fixture", { type: "files", op: "delete", path: bulk });
  // A real web page in a real browser. Its products are links and each has "Remove" written as plain words
  // (a div the page reacts to, not a button): the list must show them, and pressing one must remove that product only.
  const edge = ["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"].find((f) => existsSync(f));
  if (!edge) note("a browser is there to try a web page in", false, "msedge.exe was not found");
  else {
    const drawing = path.join(tmpdir(), `shadow-draw-${Date.now()}.html`);
    writeFileSync(drawing, `<!doctype html><meta charset="utf-8"><title>Shadow drawing check</title><style>body{margin:0;font:24px sans-serif}canvas{position:fixed;left:20vw;top:20vh;width:60vw;height:60vh;background:#fff;border:2px solid #777;touch-action:none}p{position:fixed;left:20vw;top:10vh}</style><p id="result">Canvas ready</p><canvas width="1000" height="1000"></canvas><script>const c=document.querySelector('canvas'),x=c.getContext('2d');let down=false,count=0;function pos(e){const r=c.getBoundingClientRect();return[(e.clientX-r.left)*1000/r.width,(e.clientY-r.top)*1000/r.height]}c.onpointerdown=e=>{down=true;x.beginPath();x.moveTo(...pos(e));c.setPointerCapture(e.pointerId)};c.onpointermove=e=>{if(down){x.lineWidth=8;x.lineTo(...pos(e));x.stroke()}};c.onpointerup=()=>{down=false;const drawn=x.getImageData(0,0,1000,1000).data.some((n,i)=>i%4===3&&n>0);document.getElementById('result').textContent=drawn?'Stroke verified '+(++count):'No pixels';document.title=drawn?'Shadow stroke verified':'Shadow drawing check'};</script>`);
    spawn(edge, ["--no-first-run", "--no-default-browser-check", "--new-window", pathToFileURL(drawing).href], { stdio: "ignore" });
    await sleep(3500);
    await act({ type: "window", op: "maximize", app: "Shadow drawing check" });
    await act({ type: "window", op: "focus", app: "Shadow drawing check" });
    const stroke = await step("draw a native multi-point stroke", { type: "stroke", points: [0.35,0.45,0.45,0.55,0.55,0.45,0.65,0.55], glide: 35 });
    const drawingRead = await act({ type: "read" });
    note("the real browser canvas received drawn pixels", stroke.ok && /Stroke verified|Shadow stroke verified/.test(drawingRead.result || ""), drawingRead.result || drawingRead.error);
    await act({ type: "window", op: "close", app: "Shadow stroke verified" });
    const stamp = Date.now(), page = path.join(tmpdir(), `sky-cart-${stamp}.html`), profile = path.join(tmpdir(), `sky-edge-${stamp}`);
    const card = (n) => `<div style="margin:24px 0;padding:18px;border:1px solid #bbb"><a href="#">${n}</a><p>Rs 500</p><div onclick="this.parentNode.remove()" style="cursor:pointer;color:#06c;display:inline-block;margin-right:30px">Remove</div><span onclick="void 0" style="cursor:pointer">Save for later</span></div>`;
    writeFileSync(page, `<!doctype html><meta charset="utf-8"><title>Sky cart test</title><body style="font:20px sans-serif;margin:40px"><h1>Your cart</h1>${["Blue cotton shirt", "Wireless mouse", "Steel water bottle"].map(card).join("")}</body>`);
    spawn(edge, ["--no-first-run", "--no-default-browser-check", "--disable-sync", `--user-data-dir=${profile}`, "--new-window", pathToFileURL(page).href], { detached: true, stdio: "ignore" }).unref();
    await sleep(7000);
    await act({ type: "window", op: "maximize", app: "Sky cart test" });
    await act({ type: "window", op: "focus", app: "Sky cart test" });
    const count = (r, re) => (String(r.result || "").match(re) || []).length;
    let web = await act({ type: "look" });
    // A browser tells Windows about its page only once something has asked: the first answers can be thin.
    for (let i = 0; i < 5 && count(web, /"Remove" text \d+,\d+/g) < 3; i++) { await sleep(1500); web = await act({ type: "look" }); }
    note("a web page's plain words are listed so they can be pressed", web.ok && count(web, /"Remove" text \d+,\d+/g) === 3, web.result || web.error);
    note("the page's products are listed as links", web.ok && /"Wireless mouse" link \d+,\d+/.test(web.result || "") && /"Blue cotton shirt" link/.test(web.result || ""), "");
    const spots = [...String(web.result || "").matchAll(/"Remove" text (\d+),(\d+)/g)].map((m) => ({ nx: Number(m[1]) / 1000, ny: Number(m[2]) / 1000 }));
    if (spots[1]) {
      const press = await step("press the second product's Remove, chosen from the list", { type: "click", ...spots[1], target: "Remove", strict: true, glide: 90 });
      await sleep(800);
      const after = await act({ type: "look" });
      note("that product, and only that one, left the page", press.ok && after.ok && !/"Wireless mouse" link/.test(after.result || "") && /"Blue cotton shirt" link/.test(after.result || "") && /"Steel water bottle" link/.test(after.result || "") && count(after, /"Remove" text/g) === 2, after.result || after.error);
      // The model's own guess at a spot, with the name of something that is elsewhere: nothing may be pressed.
      const link = /"Blue cotton shirt" link (\d+),(\d+)/.exec(after.result || "");
      if (link) {
        const wrong = await act({ type: "click", nx: Number(link[1]) / 1000, ny: Number(link[2]) / 1000, target: "Steel water bottle" });
        note("a spot on one link with another link's name is pressed only where that name is", wrong.ok ? /"Steel water bottle/.test(wrong.result || "") : /Nothing was pressed/.test(wrong.error || ""), wrong.result || wrong.error);
      }
    }
    ps(`Get-CimInstance Win32_Process -Filter "name='msedge.exe'" | Where-Object { $_.CommandLine -like '*sky-edge-${stamp}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`);
  }
} catch (e) {
  note("self test ran to the end", false, e.message);
}
ps("Get-Process notepad -ErrorAction SilentlyContinue | Stop-Process -Force");
writeFileSync("Aura-selftest.txt", [`AURA desktop helper self test, ${new Date().toISOString()}, commit ${process.env.GITHUB_SHA || "local"}`, ...lines].join("\n") + "\n");
child.disconnect();
process.exit(lines.some((l) => l.startsWith("FAIL")) ? 1 : 0);
