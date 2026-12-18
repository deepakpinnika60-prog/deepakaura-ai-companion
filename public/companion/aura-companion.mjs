#!/usr/bin/env node
// AURA Desktop Companion — Windows-first local agent. Zero dependencies (Node 18+).
// Runs only on 127.0.0.1, requires a pairing token, logs every action locally.
import http from "node:http";
import { execFile, spawn } from "node:child_process";
import { promises as fs, existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const PORT = 47821;
const HOME = path.join(os.homedir(), ".aura-companion");
const CFG = path.join(HOME, "config.json");
const LOG = path.join(HOME, "activity.log");
const ORIGINS = [/^https:\/\/(www\.)?auramax\.space$/, /^https:\/\/[a-z0-9-]+\.lovable\.app$/, /^http:\/\/localhost(:\d+)?$/];
const AUTO_ORIGINS = [/^https:\/\/(www\.)?auramax\.space$/, /^https:\/\/deepakaura-ai-companion\.lovable\.app$/, /^https:\/\/aura-si\.lovable\.app$/, /^https:\/\/id-preview--f757d944-a68f-4bba-8f80-e8007e4cb873\.lovable\.app$/, /^http:\/\/localhost(:\d+)?$/];
if (!existsSync(HOME)) mkdirSync(HOME, { recursive: true });

let cfg = { token: "", pairCode: "", allowedFolders: [path.join(os.homedir(), "Downloads"), path.join(os.homedir(), "Documents"), path.join(os.homedir(), "Desktop")], allowedApps: [], paused: false };
try { cfg = { ...cfg, ...JSON.parse(readFileSync(CFG, "utf8")) }; } catch {}
const save = () => writeFileSync(CFG, JSON.stringify(cfg, null, 2));
if (!cfg.token) { cfg.pairCode = String(crypto.randomInt(100000, 999999)); save(); }
const log = (msg) => { const line = `${new Date().toISOString()}  ${msg}`; appendFileSync(LOG, line + "\n"); console.log(line); };

const isWin = process.platform === "win32";
// Build machines check the helper with PowerShell 7; on a laptop it is always Windows PowerShell.
const SHELL = process.env.AURA_COMPANION_SHELL || "powershell.exe";
const canShell = isWin || !!process.env.AURA_COMPANION_SHELL;
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
// Loaded once per PowerShell. Written for the C# 5 compiler that ships with Windows.
const WIN32 = isWin ? `Add-Type -AssemblyName System.Windows.Forms,System.Drawing;
if(-not ('W' -as [type])){Add-Type @'
using System;using System.Text;using System.Threading;using System.Collections.Generic;using System.Runtime.InteropServices;
public class W{
[DllImport("user32.dll")]public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")]public static extern bool SetCursorPos(int x,int y);
[DllImport("user32.dll")]public static extern void mouse_event(int f,int x,int y,int d,UIntPtr e);
[DllImport("user32.dll")]public static extern void keybd_event(byte k,byte s,int f,UIntPtr e);
[DllImport("user32.dll")]public static extern int GetSystemMetrics(int i);
[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);
[DllImport("user32.dll")]public static extern bool BringWindowToTop(IntPtr h);
[DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);
[DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);
[DllImport("user32.dll")]public static extern bool IsIconic(IntPtr h);
[DllImport("user32.dll")]public static extern int GetWindowTextLength(IntPtr h);
[DllImport("user32.dll")]public static extern int GetWindowLong(IntPtr h,int i);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetClassName(IntPtr h,StringBuilder s,int n);
[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
[DllImport("kernel32.dll")]public static extern uint GetCurrentThreadId();
[DllImport("user32.dll")]public static extern bool AttachThreadInput(uint a,uint b,bool on);
[DllImport("dwmapi.dll")]public static extern int DwmGetWindowAttribute(IntPtr h,int a,out int v,int n);
public delegate bool EnumProc(IntPtr h,IntPtr l);
[DllImport("user32.dll")]public static extern bool EnumWindows(EnumProc f,IntPtr l);
// Positions arrive as 0-1 of the main screen.
public static void Go(double nx,double ny){SetCursorPos((int)(nx*GetSystemMetrics(0)),(int)(ny*GetSystemMetrics(1)));}
public static void Press(int down,int up,int n){for(int i=0;i<n;i++){mouse_event(down,0,0,0,UIntPtr.Zero);Thread.Sleep(30);mouse_event(up,0,0,0,UIntPtr.Zero);Thread.Sleep(70);}}
public static void Hold(int f){mouse_event(f,0,0,0,UIntPtr.Zero);}
public static void Wheel(int notches){mouse_event(0x0800,0,0,-120*notches,UIntPtr.Zero);}
static bool Top(IntPtr h){return (GetWindowLong(h,-20)&0x8)!=0;}
// A window a person would call "an app": visible, titled, not a tool strip, not hidden by Windows.
static bool App(IntPtr h){
if(!IsWindowVisible(h)||IsIconic(h)||GetWindowTextLength(h)==0)return false;
int ex=GetWindowLong(h,-20);if((ex&0x80)!=0||(ex&0x08000000)!=0)return false;
int cloaked=0;try{DwmGetWindowAttribute(h,14,out cloaked,4);}catch(Exception){}
if(cloaked!=0)return false;
StringBuilder c=new StringBuilder(64);GetClassName(h,c,64);string n=c.ToString();
return n!="Progman"&&n!="WorkerW"&&n!="Shell_TrayWnd";}
// Front to back.
public static long[] Wins(){List<long> r=new List<long>();EnumWindows(delegate(IntPtr h,IntPtr l){if(App(h))r.Add(h.ToInt64());return true;},IntPtr.Zero);return r.ToArray();}
public static bool Focus(IntPtr h){
if(IsIconic(h))ShowWindow(h,9);
SetForegroundWindow(h);if(GetForegroundWindow()==h)return true;
uint p;uint me=GetCurrentThreadId();uint fg=GetWindowThreadProcessId(GetForegroundWindow(),out p);
bool on=fg!=0&&fg!=me&&AttachThreadInput(me,fg,true);
BringWindowToTop(h);SetForegroundWindow(h);
if(on)AttachThreadInput(me,fg,false);
if(GetForegroundWindow()==h)return true;
keybd_event(0x12,0,0,UIntPtr.Zero);SetForegroundWindow(h);keybd_event(0x12,0,2,UIntPtr.Zero);Thread.Sleep(40);
return GetForegroundWindow()==h;}
// Keys must never land in Sky Cloud's own bar: the keyboard goes back to the window the user was in.
public static void Away(long[] own){
if(own==null)own=new long[0];
if(Array.IndexOf(own,GetForegroundWindow().ToInt64())<0)return;
long[] w=Wins();long pick=0;
foreach(long h in w){if(Array.IndexOf(own,h)>=0)continue;if(!Top(new IntPtr(h))){pick=h;break;}if(pick==0)pick=h;}
if(pick!=0){Focus(new IntPtr(pick));Thread.Sleep(120);}}
// The window that appeared since "before", brought to the front.
public static bool Fresh(long[] before,int tries){
if(before==null)before=new long[0];
for(int i=0;i<tries;i++){Thread.Sleep(150);foreach(long h in Wins()){if(Array.IndexOf(before,h)<0){Focus(new IntPtr(h));return true;}}}
return false;}
}
'@};[W]::SetProcessDPIAware()|Out-Null;` : "";

// One PowerShell stays open and runs every action: starting a new one each time costs about a second.
// It reads one base64 line per command and answers with one line: 1 or 0, then the base64 output.
const LOOP = "$ErrorActionPreference='Stop';while($true){$l=[Console]::In.ReadLine();if($null -eq $l){break};try{$o=(Invoke-Expression ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($l)))|Out-String);$k='1'}catch{$o=$_.Exception.Message;$k='0'};[Console]::Out.WriteLine($k+[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes([string]$o)))}";
class ShellDown extends Error { constructor(sent) { super("The laptop's controls restarted in the middle of this step. Check the screen before going on."); this.sent = sent; } }
let shell = null, current = null, shellFails = 0, chain = Promise.resolve();

function startShell() {
  const child = spawn(SHELL, [...(isWin ? ["-Sta"] : []), "-NoProfile", "-NoLogo", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", Buffer.from(LOOP, "utf16le").toString("base64")], { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
  let buf = "";
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (d) => {
    buf += d;
    for (let i; (i = buf.indexOf("\n")) >= 0;) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      const job = current;
      if (!line || job?.child !== child || !/^[01]/.test(line)) continue;
      current = null; clearTimeout(job.timer); shellFails = 0;
      const out = Buffer.from(line.slice(1), "base64").toString("utf8").trim();
      if (line[0] === "1") job.res(out); else job.rej(new Error(out.slice(0, 400) || "The step failed"));
    }
  });
  const gone = () => {
    if (shell === child) shell = null;
    const job = current;
    if (job?.child !== child) return;
    current = null; clearTimeout(job.timer); shellFails++;
    job.rej(new ShellDown(job.sent));
  };
  child.on("error", gone); child.on("exit", gone);
  child.stdin.on("error", () => {});
  return child;
}
const viaShell = (script, ms) => new Promise((res, rej) => {
  let child;
  try { child = shell ?? (shell = startShell()); } catch { shellFails++; return rej(new ShellDown(false)); }
  const job = { child, res, rej, sent: false, timer: setTimeout(() => child.kill(), ms) };
  current = job;
  child.stdin.write(Buffer.from(script, "utf8").toString("base64") + "\n", (e) => { if (!e) job.sent = true; });
});
const psOnce = (script) => new Promise((res, rej) => {
  execFile(SHELL, ["-NoProfile", "-NonInteractive", "-Command", script], { maxBuffer: 64 << 20, windowsHide: true }, (e, out, err) => e ? rej(new Error(String(err || e.message).slice(0, 400))) : res(out.trim()));
});
async function runScript(script, ms) {
  if (shellFails < 3) {
    // A step that never reached the open PowerShell is safe to run the slow way; one that did is not run twice.
    try { return await viaShell(script, ms); } catch (e) { if (!(e instanceof ShellDown) || e.sent) throw e; }
  }
  return psOnce(script);
}
/** Runs PowerShell, one script at a time. */
function ps(script, ms = 20000) {
  if (!canShell) return Promise.reject(new Error("Screen control currently supports Windows only"));
  const run = chain.then(() => runScript(WIN32 + script, ms));
  chain = run.catch(() => {});
  return run;
}

let scale = 1;
async function screenshot() {
  const out = await ps(`$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds;$bmp=New-Object Drawing.Bitmap $b.Width,$b.Height;$g=[Drawing.Graphics]::FromImage($bmp);$g.CopyFromScreen($b.Location,[Drawing.Point]::Empty,$b.Size);
$s=[Math]::Min(1,1280/$b.Width);$w=[int]($b.Width*$s);$h=[int]($b.Height*$s);$r=New-Object Drawing.Bitmap $bmp,$w,$h;
$ms=New-Object IO.MemoryStream;$enc=[Drawing.Imaging.ImageCodecInfo]::GetImageEncoders()|?{$_.MimeType -eq 'image/jpeg'};$p=New-Object Drawing.Imaging.EncoderParameters 1;$p.Param[0]=New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality),[long]60;$r.Save($ms,$enc,$p);
"$($b.Width)|$w|$h|"+[Convert]::ToBase64String($ms.ToArray())`);
  const [full, w, h, b64] = out.split("|");
  scale = Number(full) / Number(w);
  return { image: b64, width: Number(w), height: Number(h) };
}

function inside(p) {
  const abs = path.resolve(String(p || ""));
  if (!cfg.allowedFolders.some((f) => abs.toLowerCase().startsWith(path.resolve(f).toLowerCase() + path.sep) || abs.toLowerCase() === path.resolve(f).toLowerCase()))
    throw new Error(`Folder not allowed: ${abs}. Allowed: ${cfg.allowedFolders.join(", ")}`);
  if (/(password|\.ssh|wallet|\.aws|credential|\.env)/i.test(abs)) throw new Error("Sensitive path blocked");
  return abs;
}

/** Folders people ask for by name. */
const FOLDERS = { desktop: "Desktop", documents: "MyDocuments", "my documents": "MyDocuments", pictures: "MyPictures", photos: "MyPictures", music: "MyMusic", videos: "MyVideos", home: "UserProfile", "user folder": "UserProfile" };
const EXPLORER = /^(file ?explorer|windows explorer|explorer|files|my files|this pc|my computer)$/i;

async function act(a) {
  if (cfg.paused) throw new Error("Companion is paused");
  const X = Math.round((a.x ?? 0) * scale), Y = Math.round((a.y ?? 0) * scale);
  // Sky Cloud sends positions as 0-1 of the main screen (nx, ny); older callers send screenshot pixels.
  const frac = (v) => (typeof v === "number" && v >= 0 && v <= 1 ? v : null);
  const at = (nx, ny, x, y) => frac(nx) !== null && frac(ny) !== null ? `[W]::Go(${frac(nx)},${frac(ny)})` : `[void][W]::SetCursorPos(${x},${y})`;
  const here = at(a.nx, a.ny, X, Y);
  const mouse = (down, up, n = 1) => ps(`${here};Start-Sleep -m 60;[W]::Press(${down},${up},${n})`);
  // Sky Cloud's own windows, so typing goes to the user's app and never into the bar.
  const own = `[long[]]@(${(Array.isArray(a.own) ? a.own : []).map(Number).filter(Number.isSafeInteger).slice(0, 4).join(",")})`;
  switch (a.type) {
    case "click": await mouse(2, 4); return "clicked";
    case "double_click": await mouse(2, 4, 2); return "double-clicked";
    case "right_click": await mouse(8, 16); return "right-clicked";
    case "type": await ps(`[W]::Away(${own});Set-Clipboard -Value ${q(a.text)};Start-Sleep -m 80;[System.Windows.Forms.SendKeys]::SendWait('^v');Start-Sleep -m 80`); return `typed ${String(a.text).length} chars`;
    case "key": await ps(`[W]::Away(${own});[System.Windows.Forms.SendKeys]::SendWait(${q(a.keys)});Start-Sleep -m 60`); return `pressed ${a.keys}`;
    case "move": await ps(here); return "moved";
    case "drag": {
      const X2 = Math.round((a.x2 ?? 0) * scale), Y2 = Math.round((a.y2 ?? 0) * scale);
      await ps(`${here};Start-Sleep -m 80;[W]::Hold(2);Start-Sleep -m 140;${at(a.nx2, a.ny2, X2, Y2)};Start-Sleep -m 180;[W]::Hold(4)`);
      return "dragged";
    }
    case "scroll": {
      const spot = frac(a.nx) !== null && frac(a.ny) !== null ? here : a.x || a.y ? `[void][W]::SetCursorPos(${X},${Y})` : "[W]::Go(0.5,0.5)";
      await ps(`${spot};Start-Sleep -m 40;[W]::Wheel(${Math.max(-20, Math.min(20, Math.round(a.amount ?? 3)))})`);
      return "scrolled";
    }
    case "open_url": {
      if (!/^https?:\/\//i.test(a.url)) throw new Error("Only http(s) URLs");
      await ps(`$b=[W]::Wins();Start-Process ${q(a.url)};[void][W]::Fresh($b,8)`);
      return `opened ${a.url}`;
    }
    case "open_app": {
      const app = String(a.app ?? "").trim(), name = app.toLowerCase();
      if (!app) throw new Error("No app name");
      // A folder by its everyday name, then a program by name or path, then the closest app in the Start menu (Store apps included).
      const start = name === "downloads" ? "Start-Process explorer.exe 'shell:Downloads'"
        : FOLDERS[name] ? `Start-Process explorer.exe ('"'+[Environment]::GetFolderPath(${q(FOLDERS[name])})+'"')`
        : EXPLORER.test(name) ? "Start-Process explorer.exe"
        : `$n=${q(app)};try{Start-Process -FilePath $n}catch{$e=[System.Management.Automation.WildcardPattern]::Escape($n);$all=Get-StartApps;$m=$all|Where-Object{$_.Name -eq $n}|Select-Object -First 1;if(-not $m){$m=$all|Where-Object{$_.Name -like ($e+'*')}|Sort-Object {$_.Name.Length}|Select-Object -First 1};if(-not $m){$m=$all|Where-Object{$_.Name -like ('*'+$e+'*')}|Sort-Object {$_.Name.Length}|Select-Object -First 1};if($m){Start-Process ('shell:AppsFolder\\'+$m.AppID)}else{throw ('No app called '+$n+' was found on this computer.')}}`;
      const shown = await ps(`$b=[W]::Wins();${start};if([W]::Fresh($b,16)){'window'}else{'none'}`);
      return shown === "window" ? `opened ${app}; its window is in front` : `started ${app}; no new window appeared yet, check the screen`;
    }
    case "list_files": { const d = inside(a.path); const items = await fs.readdir(d, { withFileTypes: true }); return items.slice(0, 300).map((i) => (i.isDirectory() ? "[dir] " : "") + i.name).join("\n"); }
    case "make_folder": await fs.mkdir(inside(a.path), { recursive: true }); return `created ${a.path}`;
    case "move_file": case "rename_file": { const to = inside(a.to); await fs.mkdir(path.dirname(to), { recursive: true }); await fs.rename(inside(a.path), to); return `moved → ${to}`; }
    case "read_text": return (await fs.readFile(inside(a.path), "utf8")).slice(0, 20000);
    case "write_text": await fs.writeFile(inside(a.path), String(a.text ?? "")); return `wrote ${a.path}`;
    case "wait": await new Promise((r) => setTimeout(r, Math.min(5000, a.ms ?? 1000))); return "waited";
    default: throw new Error("Unknown action " + a.type);
  }
}

const read = (req) => new Promise((r) => { let s = ""; req.on("data", (c) => (s += c)); req.on("end", () => { try { r(JSON.parse(s || "{}")); } catch { r({}); } }); });

http.createServer(async (req, res) => {
  const origin = req.headers.origin || "";
  if (ORIGINS.some((o) => o.test(origin))) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Aura-Token");
    res.setHeader("Access-Control-Allow-Private-Network", "true");
  } else if (origin) { res.writeHead(403).end(); return; }
  if (req.method === "OPTIONS") return res.writeHead(204).end();
  const send = (code, o) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
  try {
    const body = req.method === "POST" ? await read(req) : {};
    if (req.url === "/auto-pair") {
      // No code needed: only the AURA website (checked by browser Origin) can pair, and only while unpaired.
      if (!AUTO_ORIGINS.some((o) => o.test(origin))) return send(403, { error: "Origin not allowed" });
      if (cfg.token && body.token === cfg.token) return send(200, { token: cfg.token, platform: process.platform, host: os.hostname() });
      if (cfg.token) return send(409, { error: "Already paired with another browser. Unpair first." });
      cfg.token = crypto.randomBytes(24).toString("hex"); cfg.pairCode = ""; save(); log(`Auto-paired with ${origin}`);
      return send(200, { token: cfg.token, platform: process.platform, host: os.hostname() });
    }
    if (req.url === "/pair") {
      if (!cfg.pairCode || String(body.code) !== cfg.pairCode) return send(401, { error: "Wrong pairing code" });
      cfg.token = crypto.randomBytes(24).toString("hex"); cfg.pairCode = ""; save(); log("Paired with AURA web");
      return send(200, { token: cfg.token, platform: process.platform, host: os.hostname() });
    }
    if (!cfg.token || req.headers["x-aura-token"] !== cfg.token) return send(401, { error: "Not paired" });
    if (req.url === "/status") return send(200, { ok: true, version: 3, platform: process.platform, host: os.hostname(), paused: cfg.paused, allowedFolders: cfg.allowedFolders });
    if (req.url === "/screenshot") return send(200, await screenshot());
    if (req.url === "/permissions") { if (Array.isArray(body.allowedFolders)) cfg.allowedFolders = body.allowedFolders.map(String); if (typeof body.paused === "boolean") cfg.paused = body.paused; save(); log(`Permissions updated: ${cfg.allowedFolders.join("; ")} paused=${cfg.paused}`); return send(200, { ok: true }); }
    if (req.url === "/unpair") { cfg.token = ""; cfg.pairCode = String(crypto.randomInt(100000, 999999)); save(); log("Unpaired"); return send(200, { ok: true }); }
    if (req.url === "/log") return send(200, { log: existsSync(LOG) ? readFileSync(LOG, "utf8").split("\n").slice(-200).join("\n") : "" });
    if (req.url === "/action") { const r = await act({ ...body, own: [] }); log(`${body.type} ${JSON.stringify({ ...body, text: body.text ? `[${String(body.text).length} chars]` : undefined })} → ok`); return send(200, { ok: true, result: r }); }
    send(404, { error: "not found" });
  } catch (e) { log(`ERROR ${e.message}`); send(500, { error: e.message }); }
}).on("error", (e) => {
  // Another copy already holds the port: Sky Cloud still works, it talks to this helper directly.
  log(`Local port unavailable: ${e.message}`);
}).listen(PORT, "127.0.0.1", () => {
  console.log("\n  AURA Desktop Companion is running on this laptop.");
  console.log(cfg.token ? "  Connected. Keep this window open. Close it to stop AURA instantly.\n" : "  Connecting automatically to the AURA website...\n");
  console.log(`  Activity log: ${LOG}\n`);
});

// Sky Cloud's own line: the AURA desktop app started this helper and talks to it directly.
// Nothing here goes over the network and no pairing is involved, so it cannot go stale.
if (process.send) {
  process.on("message", async (m) => {
    if (!m || m.kind !== "sky" || typeof m.id !== "number") return;
    const reply = (o) => { try { process.send({ kind: "sky", id: m.id, ...o }); } catch { /* the app closed */ } };
    try {
      if (m.op === "status") {
        // Also warms PowerShell up, so the first real action is not the slow one.
        const shell = await ps("'ready'", 40000).then(() => "", (e) => e.message || "PowerShell did not start");
        return reply({ ok: true, platform: process.platform, paused: cfg.paused, shell });
      }
      if (m.op === "act") {
        const a = m.action && typeof m.action === "object" ? m.action : {};
        const result = await act({ ...a, own: m.own });
        log(`sky ${a.type} ${JSON.stringify({ ...a, text: a.text ? `[${String(a.text).length} chars]` : undefined })} → ok`);
        return reply({ ok: true, result });
      }
      reply({ ok: false, error: "Unknown request" });
    } catch (e) {
      log(`ERROR ${e.message}`);
      reply({ ok: false, error: String(e.message).slice(0, 300) });
    }
  });
  // The app is gone: this helper must not stay behind holding the port.
  process.on("disconnect", () => { try { shell?.kill(); } catch { /* already gone */ } process.exit(0); });
}
