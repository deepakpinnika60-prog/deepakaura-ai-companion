// Runs the helper's own C# (how a click is aimed, how the controls on the screen are listed, how the
// pointer travels) against a made-up chat app, with only Windows' side faked (aimtest/Stub.cs). On the
// Windows build machine it uses the same C# 5 compiler that Windows PowerShell uses on a laptop; elsewhere
// it uses Mono when that is installed. It does not move a real pointer: selftest.mjs does that.
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const helper = [here("./aura-companion.mjs"), here("../public/companion/aura-companion.mjs")].find((p) => existsSync(p));
const report = (lines) => { if (process.env.GITHUB_SHA) { try { appendFileSync(here("./Aura-selftest.txt"), ["", "Aiming and listing checks (made-up window, real helper code)", ...lines].join("\n") + "\n"); } catch { /* the report is optional */ } } };
const fail = (why) => { console.log(`FAIL  aiming checks could not run  (${why})`); report([`FAIL  aiming checks could not run  (${why})`]); process.exit(1); };
if (!helper) fail("the helper file was not found");

const classes = [...readFileSync(helper, "utf8").matchAll(/@'\r?\n([\s\S]*?)\r?\n'@/g)].map((m) => m[1]);
if (classes.length !== 2) fail(`expected the helper's two C# classes, found ${classes.length}`);
// Only the four calls into Windows are swapped for answers about a 1920x1080 screen with one window.
const EDGE = [
  [/\[DllImport\("user32\.dll"\)\]static extern IntPtr WindowFromPoint\(PT p\);/, "static IntPtr WindowFromPoint(PT p){return new IntPtr(100);}"],
  [/\[DllImport\("user32\.dll"\)\]static extern IntPtr GetAncestor\(IntPtr h,uint f\);/, "static IntPtr GetAncestor(IntPtr h,uint f){return h;}"],
  [/\[DllImport\("user32\.dll"\)\]static extern IntPtr GetForegroundWindow\(\);/, "static IntPtr GetForegroundWindow(){return new IntPtr(100);}"],
  [/\[DllImport\("user32\.dll"\)\]static extern int GetSystemMetrics\(int i\);/, "static int GetSystemMetrics(int i){return i==0?1920:1080;}"],
];
let u = classes[1];
for (const [from, to] of EDGE) { if (!from.test(u)) fail(`the helper no longer has ${from.source.slice(0, 60)}`); u = u.replace(from, to); }
if (/DllImport/.test(u)) fail("class U calls into Windows somewhere this check does not know about");

const dir = mkdtempSync(path.join(tmpdir(), "sky-aim-"));
try {
  writeFileSync(path.join(dir, "W.cs"), classes[0]);
  writeFileSync(path.join(dir, "U.cs"), classes[1]);
  writeFileSync(path.join(dir, "Urun.cs"), u);
  for (const f of ["Stub.cs", "Aim.cs"]) writeFileSync(path.join(dir, f), readFileSync(here(`./aimtest/${f}`)));
  const win = process.platform === "win32";
  const net = win ? path.join(process.env.WINDIR || "C:\\Windows", "Microsoft.NET", "Framework64", "v4.0.30319") : "";
  const has = (cmd) => spawnSync(cmd, ["--version"], { encoding: "utf8" }).status === 0;
  if (!win && !(has("mcs") && has("mono"))) { console.log("SKIP  aiming checks need Windows or Mono"); process.exit(0); }
  const compile = (out, files, kind) => win
    ? execFileSync(path.join(net, "csc.exe"), ["/nologo", "/nowarn:0649,0169,0414", `/target:${kind}`, `/out:${out}`, `/r:${path.join(net, "WPF", "WindowsBase.dll")}`, ...files], { cwd: dir, encoding: "utf8" })
    : execFileSync("mcs", ["-langversion:5", "-nowarn:0649,0169,0414", `-target:${kind}`, `-out:${out}`, "-r:WindowsBase.dll", ...files], { cwd: dir, encoding: "utf8" });
  // First the helper's code exactly as written, then the same code with the four Windows calls answered, plus the checks.
  try { compile("real.dll", ["W.cs", "U.cs", "Stub.cs"], "library"); compile("aim.exe", ["W.cs", "Urun.cs", "Stub.cs", "Aim.cs"], "exe"); }
  catch (e) { fail(`the helper's C# did not compile: ${String(e.stdout || e.message).replace(/\s+/g, " ").slice(0, 600)}`); }
  const run = win ? spawnSync(path.join(dir, "aim.exe"), [], { cwd: dir, encoding: "utf8" }) : spawnSync("mono", ["aim.exe"], { cwd: dir, encoding: "utf8" });
  const out = String(run.stdout || "").trim();
  console.log(out);
  report(out.split(/\r?\n/).filter((l) => /^(PASS|FAIL|ALL PASS|\d+ FAILED)/.test(l)));
  process.exitCode = run.status === 0 && /ALL PASS/.test(out) ? 0 : 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
