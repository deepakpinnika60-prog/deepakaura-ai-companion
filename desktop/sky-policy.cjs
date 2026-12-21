// The AURA desktop app's own rules for what Shadow may do on this laptop. The bar page decides
// first (src/lib/skycloud/skyGuard.ts keeps the same rules), but a page is not trusted: every action
// is judged again here, in the app's main process, from the cleaned action alone. Anything that
// installs, deletes, changes the system or cannot be undone needs an approval the user gave on the
// app's own card on the screen, for that exact action, used once and soon expired. Pure: no Electron.
const crypto = require("crypto");

/** How long the card waits for the user, and how long an approval stays good before the step must start. */
const REVIEW_MS = 60000;
const GRANT_MS = 20000;
/** Steps a minute this laptop will take from the bar, whatever the page says. */
const PER_MINUTE = 120;

const SECRET_FIELD = /pass ?(word|code|phrase)|\botp\b|one[- ]?time|\bpin\b(?! ?code)|\bmpin\b|\bcvv\b|\bcvc\b|security code|verification code|card (number|no)|\b2fa\b|secret key|recovery (code|phrase)|seed phrase|పాస్\s?వర్డ్|ఓటీపీ|पासवर्ड|ओटीपी/i;
const RISKY_TARGET = /\b(send|post|publish|tweet|reply all|pay(ment)?|buy|purchase|place (the |my )?order|order now|check ?out|delete|erase|format|factory reset|uninstall|install|transfer|withdraw|donate|subscribe|book now|grant|authori[sz]e|empty (the )?(trash|recycle bin))\b|పంపు|పంపించ|చెల్లించ|తొలగించ|भेज|भुगतान|हटा/i;
const RISKY_KEYS = /\+\{DEL(ETE)?\}|#[\^%+]*[rx]|\{LWIN\}/i;
/** Risks the model may declare that make a step wait for the user. It can only add to the rules, never remove one. */
const REVIEW_RISKS = ["send", "delete", "pay", "install", "account"];
const RISKS = ["none", "send", "delete", "pay", "credential", "submit", "install", "account"];
const POWER_APP = /^(cmd|command|powershell|pwsh|wt|windowsterminal|terminal|regedit|reg|mshta|wscript|cscript|msiexec|rundll32|regsvr32|sc|schtasks|taskkill|diskpart|format|shutdown|bcdedit|net|netsh|gpedit|mmc|control)(\.exe|\.msc|\.cpl)?$/i;
const RUNNABLE = /\.(exe|msi|msix|appx|bat|cmd|com|scr|pif|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|hta|lnk|reg|jar|cpl|msc|dll|url)$/i;
const APP_NAME = /^[\p{L}\p{N} ._+&'()-]{1,80}$/u;
const SETTINGS_PAGE = /^ms-settings:[a-z0-9-]*$/i;
const LOCAL_PATH = /^[a-z]:[\\/][^<>"|?*\n]{0,240}$/i;
const SECRET_PATH = /(^|[\\/])\.(ssh|aws|gnupg|kube|azure|docker)([\\/]|$)|wallet|credential|passw(or)?d|(^|[\\/])\.env(\.[\w-]+)?$|id_(rsa|ed25519|ecdsa)|\.(pem|pfx|p12|kdbx|ppk)$|[\\/](login data|cookies|web data)$|keychain/i;
const SYSTEM_PATH = /^[a-z]:[\\/](windows|program files( \(x86\))?|programdata|\$recycle\.bin|system volume information|recovery|boot)([\\/]|$)|[\\/]appdata([\\/]|$)/i;

const RUINOUS = [
  [/\bformat(\.com)?\s+[a-z]:|\b(diskpart|bcdedit|vssadmin|mkfs\w*|fdisk)\b|\bcipher\s+\/w|\bdd\s+if=/i, "It can wipe or break a disk."],
  [/\b(rd|rmdir|del|erase|rm|remove-item|ri)\b[^&|;]*\s["']?([a-z]:[\\/]?|[\\/]|~[\\/]?|%(userprofile|homepath|systemdrive|systemroot|windir)%[\\/]?|\$env:(userprofile|systemdrive|systemroot|windir)[\\/]?|\$home[\\/]?)["']?\s*(\/[sq]\b[^&|;]*)?(-\w+\s*)*($|[&|;])/i, "It would delete a whole drive or the whole user folder."],
  [/[\\/]windows[\\/]system32|%(systemroot|windir)%|\$env:(systemroot|windir)/i, "It touches Windows' own files."],
  [/\breg(\.exe)?\s+(delete|add|import|restore)\s+["']?hk(lm|ey_local_machine|cr|ey_classes_root)/i, "It changes the system registry."],
  [/set-mppreference|disablerealtimemonitoring|\bnetsh\s+advfirewall\s+set\b[^&|;]*\boff\b/i, "It turns the computer's protection off."],
  [/-e(nc(odedcommand)?)?\s+[a-z0-9+/=]{24,}|frombase64string|\biex\b|invoke-expression|\bmshta\b|\bcertutil\b[^&|;]*-(urlcache|decode)|\bbitsadmin\b/i, "It hides what it runs or runs something fetched from the internet."],
  [/:\(\)\s*\{|%0\s*\|\s*%0/, "It would freeze the computer."],
];
const REVIEWED = [
  [/\b(winget|choco|scoop|msiexec|pip3?|pipx|conda|gem|apt(-get)?|brew|dism|add-appxpackage|install-(module|package))\b|\b(npm|pnpm|yarn|bun)\s+(i|install|add|ci|uninstall|remove|rm|update|upgrade|link|publish|exec|dlx|create)\b|\b(npx|bunx|uvx)\b|\b(cargo|go|dotnet tool|dotnet workload)\s+(install|get|add)\b|\bdotnet\s+add\b|\bpython\d?\s+-m\s+(pip|ensurepip)\b|\bpy\s+-m\s+pip\b/i, "This command installs or removes software."],
  [/\b(del|erase|rd|rmdir|rm|remove-item|ri|unlink|shred|clear-content|clear-recyclebin)\b|\bgit\s+(clean|rm|reset\s+--hard|checkout\s+(--\s|\.)|restore\b|branch\s+-D|stash\s+(drop|clear)|push\b[^&|;]*(\s-f\b|--force))|\brobocopy\b[^&|;]*\/(mir|purge|move)/i, "This command deletes things."],
  [/\b(reg|regedit|sc|schtasks|netsh|net|setx|shutdown|logoff|taskkill|stop-process|kill|runas|icacls|takeown|attrib|powercfg|wmic|bcdboot|sfc|chkdsk|mklink|fsutil|set-executionpolicy|new-service|set-service|restart-computer|stop-computer|rundll32|regsvr32|wscript|cscript)(\.exe)?\b/i, "This command changes the system or other programs."],
  [/\b(curl|wget|iwr|irm|invoke-(webrequest|restmethod)|ftp|scp|sftp|ssh|nc|ncat|telnet|start-bitstransfer)(\.exe)?\b/i, "This command sends or fetches data over the network."],
];
const PLAIN_PROGRAMS = {
  python: true, python3: true, py: true, node: true, deno: ["run", "check", "fmt", "test", "--version", "-v"], java: true, javac: true, php: true, ruby: true, rustc: true,
  gcc: true, "g++": true, clang: true, "clang++": true, make: true, cmake: true, tsc: true, code: true, notepad: true, explorer: true,
  npm: ["run", "test", "start", "-v", "--version", "ls", "list", "init", "outdated"], pnpm: ["run", "test", "start", "-v", "--version", "ls", "list"],
  yarn: ["run", "test", "start", "-v", "--version", "list"], bun: ["run", "test", "-v", "--version"],
  git: ["status", "log", "diff", "show", "branch", "add", "commit", "init", "clone", "pull", "fetch", "push", "checkout", "switch", "stash", "remote", "tag", "merge", "rev-parse", "--version"],
  dotnet: ["run", "build", "test", "new", "--version", "--info", "--list-sdks"], go: ["run", "build", "test", "version", "fmt", "vet", "mod"], cargo: ["run", "build", "test", "check", "new", "init", "--version", "fmt"],
  dir: true, ls: true, type: true, cat: true, more: true, echo: true, cd: true, chdir: true, pwd: true, where: true, which: true, whoami: true, hostname: true, ver: true,
  systeminfo: true, ipconfig: true, ping: true, tracert: true, nslookup: true, tasklist: true, findstr: true, find: true, sort: true, tree: true, mkdir: true, md: true,
  copy: true, xcopy: true, move: true, ren: true, rename: true, set: true, title: true, cls: true, rem: true, timeout: true, pause: true, exit: true, chcp: true, fc: true, comp: true,
};

const plain = (text) => String(text ?? "").normalize("NFC").replace(/[\u200b-\u200d\ufeff]/g, "");

/** run = straight away, review = the user approves it first, refuse = never. Decided from the command's own words. */
function commandRisk(cmd) {
  const line = plain(cmd).replace(/\^(.)/g, "$1").trim();
  if (!line) return { level: "refuse", why: "There is no command to run." };
  for (const [rule, why] of RUINOUS) if (rule.test(line)) return { level: "refuse", why };
  for (const [rule, why] of REVIEWED) if (rule.test(line)) return { level: "review", why };
  const bare = line.replace(/\d?>>?\s*&\d|\d?>>?\s*("[^"]*"|[^\s&|;]+)/g, " ");
  for (const part of bare.split(/&&|\|\||[&|;\n\r]/)) {
    const words = part.trim().replace(/^[(@\s]+/, "").match(/"[^"]*"|\S+/g) || [];
    const first = words[0];
    if (!first) continue;
    const name = (first.replace(/"/g, "").split(/[\\/]/).pop() || "").toLowerCase().replace(/\.(exe|cmd|bat|com)$/, "");
    const script = /\.py$/i.test(first.replace(/"/g, "")) && !/^[\\/]{2}/.test(first);
    const allowed = Object.prototype.hasOwnProperty.call(PLAIN_PROGRAMS, name) ? PLAIN_PROGRAMS[name] : undefined;
    if (script || allowed === true) continue;
    const job = (words[1] || "").toLowerCase();
    if (Array.isArray(allowed) && allowed.includes(job)) continue;
    return { level: "review", why: allowed ? `This is not one of ${name}'s everyday jobs.` : `"${name.slice(0, 40)}" is not a program Shadow runs without showing you.` };
  }
  return { level: "run", why: "" };
}

/** Why a path may not be used, or null when it may. */
function pathProblem(value) {
  const p = String(value ?? "").trim();
  if (!p) return "That needs a file or folder path.";
  if (p.length > 260 || /[\u0000-\u001f<>"|?*]/.test(p)) return "That is not a usable file path.";
  if (/^[\\/]{2}/.test(p)) return "Files on other computers (network paths) are left alone.";
  if (p.split(/[\\/]/).includes("..")) return "A path may not climb out of its folder.";
  if (SECRET_PATH.test(p)) return "Files that hold keys, passwords or sign-ins are left alone.";
  if (SYSTEM_PATH.test(p)) return "Windows' own folders and app data are left alone.";
  return null;
}

function looksLikeCard(text) {
  const digits = String(text ?? "").replace(/[\s-]/g, "");
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

function appKind(value) {
  const a = String(value ?? "").trim();
  if (!a) return null;
  if (SETTINGS_PAGE.test(a)) return "settings";
  if (LOCAL_PATH.test(a) && !a.includes("..")) return "path";
  return APP_NAME.test(a) ? "name" : null;
}

const POINTER = ["click", "double_click", "right_click", "drag", "stroke"];
const READ_OPS = ["files:list", "files:find", "files:read", "files:info", "run:output", "clip:read", "window:list"];
/** Steps that only look: nothing on the laptop changes. */
const onlyReads = (a) => a.type === "look" || a.type === "read" || a.type === "wait" || a.type === "scan" || READ_OPS.includes(`${a.type}:${a.op || ""}`);

/**
 * The verdict on one cleaned action (the shape desktop/sky-act.cjs lets through).
 * Anything this function does not recognise is refused: the list of what may run is the whole list.
 */
function judge(a) {
  const refuse = (code, why) => ({ level: "refuse", code, why });
  const review = (why) => ({ level: "review", code: "risk", why });
  if (!a || typeof a !== "object" || typeof a.type !== "string") return refuse("invalid", "That is not an action.");
  // Every word the step is described by: the control's own name and what the model said the step was about.
  const label = plain(`${a.target || ""} ${a.about || ""}`);
  if (a.risk === "credential") return refuse("credential", "Passwords, codes, PINs and card numbers are typed by the user only.");
  if (a.type === "type" && (SECRET_FIELD.test(label) || looksLikeCard(a.text))) return refuse("credential", "Passwords, codes, PINs and card numbers are typed by the user only.");
  let command = null;
  if (a.type === "run" && (a.op === "run" || a.op === "start")) {
    command = commandRisk(a.cmd);
    if (command.level === "refuse") return refuse("command", command.why);
    if (a.cwd) { const bad = pathProblem(a.cwd); if (bad) return refuse("path", bad); }
  }
  if (a.type === "files") {
    if (a.op === "find") { if (a.path) { const bad = pathProblem(a.path); if (bad) return refuse("path", bad); } }
    else { const bad = pathProblem(a.path); if (bad) return refuse("path", bad); }
    if (a.to !== undefined) { const bad = pathProblem(a.to); if (bad) return refuse("path", bad); }
  }
  if (a.type === "open_app" && !appKind(a.app)) return refuse("invalid", "Only a program name, a settings page or a folder on this computer can be opened.");
  if (REVIEW_RISKS.includes(a.risk)) return review("This step can't easily be undone.");
  if (a.type === "key") return RISKY_KEYS.test(a.keys || "") ? review("These keys delete for good or open the Run box.") : { level: "run", code: "ok", why: "" };
  if (a.type === "type" && a.keys && RISKY_KEYS.test(a.keys)) return review("These keys delete for good or open the Run box.");
  if (a.type === "open_app") {
    const app = String(a.app).trim(), kind = appKind(app);
    if ((kind === "path" && RUNNABLE.test(app)) || (kind === "name" && POWER_APP.test(app))) return review("This opens a program that runs commands or changes the system.");
    return { level: "run", code: "ok", why: "" };
  }
  if (command) return command.level === "review" ? review(command.why) : { level: "run", code: "ok", why: "" };
  if (POINTER.includes(a.type) || a.type === "type") return RISKY_TARGET.test(label) ? review("This step can't easily be undone.") : { level: "run", code: "ok", why: "" };
  if (["scroll", "open_url", "look", "read", "wait", "scan", "files", "run", "clip", "window"].includes(a.type)) return { level: "run", code: "ok", why: "" };
  return refuse("unknown", "That is not something Shadow does on this laptop.");
}

const short = (v, max) => { const s = String(v ?? "").replace(/\s+/g, " ").trim(); return s.length > max ? `${s.slice(0, max)}…` : s; };
/** What the approval card says, in the app's own words: built from the action itself, never from text the page sent. */
function describe(a) {
  const on = a.target || a.about ? ` “${short(a.target || a.about, 60)}”` : "";
  switch (a.type) {
    case "run": return `Run “${short(a.cmd, 220)}”${a.cwd ? ` in ${short(a.cwd, 60)}` : ""}`;
    case "open_app": return `Open ${short(a.app, 120)}`;
    case "open_url": return `Open ${short(a.url, 120)}`;
    case "key": return `Press ${short(a.keys, 60)}`;
    case "type": return `Type ${String(a.text ?? "").length} characters${on ? ` into${on}` : ""}${a.keys ? `, then press ${short(a.keys, 40)}` : ""}`;
    case "click": return `Click${on}`;
    case "double_click": return `Double-click${on}`;
    case "right_click": return `Right-click${on}`;
    case "stroke": return `Draw a stroke${on}`;
    case "drag": return `Drag${on}`;
    case "files": return `Files: ${a.op} ${short(a.path || a.text, 100)}${a.to ? ` to ${short(a.to, 80)}` : ""}`;
    case "window": return `Window: ${a.op}${a.app ? ` “${short(a.app, 60)}”` : ""}`;
    case "clip": return a.op === "write" ? "Copy text to the clipboard" : "Read the clipboard";
    default: return short(a.type, 40);
  }
}

/** The identity of an action: what was approved is exactly what may run. How fast the pointer travels is not part of it. */
function actionKey(a) {
  const o = {};
  for (const k of Object.keys(a).sort()) if (k !== "glide" && k !== "ms") o[k] = a[k];
  return crypto.createHash("sha256").update(JSON.stringify(o)).digest("hex");
}

/** Approvals the user gave on the card: each is for one exact action, works once and expires. */
class Grants {
  constructor(ttl = GRANT_MS, max = 8) { this.ttl = ttl; this.max = max; this.items = new Map(); }
  issue(a, now) {
    for (const [k, until] of this.items) if (until < now) this.items.delete(k);
    while (this.items.size >= this.max) this.items.delete(this.items.keys().next().value);
    this.items.set(actionKey(a), now + this.ttl);
  }
  /** True once for an action that was approved and is still in time. The approval is gone either way. */
  take(a, now) {
    const key = actionKey(a), until = this.items.get(key);
    this.items.delete(key);
    return typeof until === "number" && until >= now;
  }
  clear() { this.items.clear(); }
  get size() { return this.items.size; }
}

/** At most `limit` steps in any minute. */
class RateGate {
  constructor(limit = PER_MINUTE) { this.limit = limit; this.times = []; }
  allow(now) {
    this.times = this.times.filter((t) => now - t < 60000);
    if (this.times.length >= this.limit) return false;
    this.times.push(now);
    return true;
  }
}

/** One line for the laptop's own record of what Shadow did. Typed text is never kept, only its length. */
function auditEntry(a, level, outcome, note, now = Date.now()) {
  const e = { at: new Date(now).toISOString(), type: String(a && a.type || "?").slice(0, 16), level, outcome };
  if (a && a.op) e.op = String(a.op).slice(0, 12);
  if (a && (a.target || a.about)) e.on = short(a.target || a.about, 80);
  if (a && a.cmd) e.cmd = short(a.cmd, 200);
  if (a && a.path) e.path = short(a.path, 160);
  if (a && a.to) e.to = short(a.to, 160);
  if (a && a.app) e.app = short(a.app, 120);
  if (a && a.url) { try { e.site = new URL(a.url).protocol === "https:" || new URL(a.url).protocol === "http:" ? new URL(a.url).host : new URL(a.url).protocol; } catch { e.site = "?"; } }
  if (a && a.keys) e.keys = short(a.keys, 40);
  const carriesText = a && (a.type === "files" ? a.op === "write" || a.op === "append" : a.type === "type" || (a.type === "clip" && a.op === "write"));
  if (carriesText) e.chars = String(a.text ?? "").length;
  if (note) e.note = short(note, 200);
  return e;
}

module.exports = { judge, describe, commandRisk, pathProblem, looksLikeCard, actionKey, Grants, RateGate, auditEntry, onlyReads, RISKS, REVIEW_RISKS, REVIEW_MS, GRANT_MS, PER_MINUTE };
