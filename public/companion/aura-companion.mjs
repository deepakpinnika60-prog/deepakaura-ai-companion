#!/usr/bin/env node
// AURA Desktop Companion — Windows-first local agent. Zero dependencies (Node 18+).
// Runs only on 127.0.0.1, requires a pairing token, logs every action locally.
import http from "node:http";
import { execFile, spawn } from "node:child_process";
import { promises as fs, existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, createReadStream } from "node:fs";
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
// Text handed to PowerShell. Plain words go in quotes; anything else travels as base64 and is decoded there,
// because PowerShell also ends a quoted string at a curly quote (’), which written text is full of.
const q = (s) => {
  const t = String(s).replace(/\u0000/g, "");
  return /^[\w .,:;\\/()@+=&%!?#\[\]-]*$/.test(t) ? `'${t}'` : `([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${Buffer.from(t, "utf8").toString("base64")}')))`;
};
// Loaded once per PowerShell. Written for the C# 5 compiler that ships with Windows.
// W is the mouse, keyboard and windows. U reads the names and places of controls from Windows itself,
// so a click lands on the thing that was named; when U cannot load, clicks go to the given spot.
const WIN32 = isWin ? `Add-Type -AssemblyName System.Windows.Forms,System.Drawing;
if(-not ('W' -as [type])){Add-Type @'
using System;using System.Text;using System.Threading;using System.Collections.Generic;using System.Runtime.InteropServices;
public class W{
[StructLayout(LayoutKind.Sequential)]public struct P{public int x;public int y;}
[DllImport("user32.dll")]public static extern bool GetCursorPos(out P p);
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
[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetWindowText(IntPtr h,StringBuilder s,int n);
[DllImport("user32.dll")]public static extern int GetWindowLong(IntPtr h,int i);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetClassName(IntPtr h,StringBuilder s,int n);
[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
[DllImport("kernel32.dll")]public static extern uint GetCurrentThreadId();
[DllImport("user32.dll")]public static extern bool AttachThreadInput(uint a,uint b,bool on);
[DllImport("dwmapi.dll")]public static extern int DwmGetWindowAttribute(IntPtr h,int a,out int v,int n);
[DllImport("user32.dll")]public static extern bool MoveWindow(IntPtr h,int x,int y,int w,int ht,bool r);
[DllImport("user32.dll")]public static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);
[DllImport("user32.dll")]public static extern bool IsZoomed(IntPtr h);
[StructLayout(LayoutKind.Sequential)]public struct R{public int l;public int t;public int r;public int b;}
[DllImport("user32.dll")]public static extern bool SystemParametersInfo(uint a,uint b,out R r,uint f);
public delegate bool EnumProc(IntPtr h,IntPtr l);
[DllImport("user32.dll")]public static extern bool EnumWindows(EnumProc f,IntPtr l);
[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out R r);
[DllImport("user32.dll")]public static extern uint MapVirtualKey(uint c,uint t);
[DllImport("winmm.dll")]public static extern uint timeBeginPeriod(uint p);
[DllImport("winmm.dll")]public static extern uint timeEndPeriod(uint p);
[DllImport("user32.dll")]public static extern short GetAsyncKeyState(int k);
[StructLayout(LayoutKind.Sequential)]public struct MI{public int dx;public int dy;public uint data;public uint flags;public uint time;public UIntPtr extra;}
[StructLayout(LayoutKind.Sequential)]public struct KI{public ushort vk;public ushort scan;public uint flags;public uint time;public UIntPtr extra;}
[StructLayout(LayoutKind.Explicit)]public struct IU{[FieldOffset(0)]public MI mi;[FieldOffset(0)]public KI ki;}
[StructLayout(LayoutKind.Sequential)]public struct IN{public uint type;public IU u;}
[DllImport("user32.dll")]public static extern uint SendInput(uint n,IN[] p,int size);
// Every key and button Sky Cloud presses carries this mark, so its own input can be told from the user's.
public static readonly UIntPtr Mine=new UIntPtr(0x05C7D1FEu);
// The modifier keys held down right now (Shift, Ctrl, Alt, Windows), by name.
public static string Held(){StringBuilder s=new StringBuilder();int[] k=new int[]{0x10,0x11,0x12,0x5B,0x5C};string[] n=new string[]{"Shift","Ctrl","Alt","Windows","Windows"};
for(int i=0;i<k.Length;i++){if((GetAsyncKeyState(k[i])&0x8000)!=0&&s.ToString().IndexOf(n[i])<0){if(s.Length>0)s.Append('+');s.Append(n[i]);}}
return s.ToString();}
// Waits for the user to let go of them: a click or a key pressed while one is held becomes a different shortcut.
// Gives back what is still held when the time is up ("" when nothing is).
public static string Clear(int ms){string h=Held();for(int t=0;h.Length>0&&t<ms;t+=30){Thread.Sleep(30);h=Held();}return h;}
// How typed text is cut up: one character to a piece, the two halves of an emoji kept together.
public static int[] Pieces(string s){List<int> r=new List<int>();if(s==null)return r.ToArray();for(int i=0;i<s.Length;i++){int n=char.IsHighSurrogate(s[i])&&i+1<s.Length&&char.IsLowSurrogate(s[i+1])?2:1;r.Add(n);i+=n-1;}return r.ToArray();}
// Types text as the characters themselves, one at a time, without touching the clipboard. It stops when another
// window comes to the front or the user holds a modifier key. Gives back how many characters went out; -1 when
// Windows took none at all (the caller then pastes instead).
public static int Text(string s,int gap){
if(s==null||s.Length==0)return 0;
IntPtr fg=GetForegroundWindow();int size=Marshal.SizeOf(typeof(IN));int at=0;
foreach(int n in Pieces(s)){
if(at>0){Thread.Sleep(gap);if(GetForegroundWindow()!=fg||Held().Length>0)return at;}
IN[] p=new IN[n*2];
for(int j=0;j<n;j++){char ch=s[at+j];bool tab=ch==(char)9;
p[j*2].type=1;p[j*2].u.ki.vk=(ushort)(tab?9:0);p[j*2].u.ki.scan=(ushort)(tab?0:ch);p[j*2].u.ki.flags=(uint)(tab?0:4);p[j*2].u.ki.extra=Mine;
p[j*2+1]=p[j*2];p[j*2+1].u.ki.flags=(uint)(tab?2:6);}
uint sent=SendInput((uint)p.Length,p,size);
if(sent<p.Length)return at==0?-1:at;
at+=n;}
return at;}
public static long Fg(){return GetForegroundWindow().ToInt64();}
// One key press with its modifiers held (Ctrl 17, Shift 16, Alt 18, Windows 91), then let go in reverse.
static void Key(int vk,bool up){bool ext=vk==91||vk==92||vk==93||(vk>=33&&vk<=40)||vk==45||vk==46||vk==44;keybd_event((byte)vk,(byte)MapVirtualKey((uint)vk,0),(ext?1:0)|(up?2:0),Mine);}
public static void Tap(int[] mods,int vk,int times){
if(mods==null)mods=new int[0];if(times<1)times=1;int down=0;
// Whatever happens in between, every modifier that went down comes up again: a key left held would ruin every later step.
try{
foreach(int m in mods){Key(m,false);down++;Thread.Sleep(12);}
for(int i=0;i<times;i++){Key(vk,false);Thread.Sleep(18);Key(vk,true);Thread.Sleep(22);}
}finally{for(int i=down-1;i>=0;i--){Key(mods[i],true);Thread.Sleep(8);}}
Thread.Sleep(25);}
// The middle of a window, in screen pixels; the middle of the screen when there is none.
public static int[] Mid(long h){R r;if(h!=0&&GetWindowRect(new IntPtr(h),out r)&&r.r>r.l&&r.b>r.t){int sw=GetSystemMetrics(0),sh=GetSystemMetrics(1);int x=(r.l+r.r)/2,y=(r.t+r.b)/2;return new int[]{x<0?0:x>=sw?sw-1:x,y<0?0:y>=sh?sh-1:y};}return new int[]{GetSystemMetrics(0)/2,GetSystemMetrics(1)/2};}
// How long a move takes: a short hop is quick, a trip across the screen takes the full time asked for.
public static int Trip(double d,int ms,int sw){if(ms<=0)return 0;double k=0.35+0.65*Math.Min(1.0,d/(sw*0.5));int t=(int)(ms*k);int floor=Math.Min(ms,20);return t<floor?floor:t;}
// Slow away, quick through the middle, slow in: the way a hand moves a mouse.
public static double Ease(double t){return t<=0?0:t>=1?1:t*t*t*(t*(t*6-15)+10);}
// Positions arrive as 0-1 of the main screen.
// The title of the window in front, so every result says where the action landed.
public static string Title(){StringBuilder s=new StringBuilder(160);GetWindowText(GetForegroundWindow(),s,160);return s.ToString().Replace((char)9,' ');}
public static string[] At(double nx,double ny){return new string[]{((int)(nx*GetSystemMetrics(0))).ToString(),((int)(ny*GetSystemMetrics(1))).ToString(),"point","",""};}
public static void Go(double nx,double ny){SetCursorPos((int)(nx*GetSystemMetrics(0)),(int)(ny*GetSystemMetrics(1)));}
// The real pointer travels to the spot instead of jumping: quick at first, gentle at the end, so the eye can follow it.
// Timed by the clock, so it takes the time asked for on any machine.
public static void Glide(int x,int y,int ms){
P p;if(ms<=0||!GetCursorPos(out p)){SetCursorPos(x,y);return;}
double dx=x-p.x,dy=y-p.y,d=Math.Sqrt(dx*dx+dy*dy);
if(d<3){SetCursorPos(x,y);return;}
int total=Trip(d,ms,GetSystemMetrics(0));
// Windows' clock ticks every 15 ms unless asked for finer: without this the pointer moves in a few big jumps.
bool fine=false;try{fine=timeBeginPeriod(1)==0;}catch(Exception){}
try{
System.Diagnostics.Stopwatch w=System.Diagnostics.Stopwatch.StartNew();
while(w.ElapsedMilliseconds<total){double e=Ease((double)w.ElapsedMilliseconds/total);SetCursorPos((int)Math.Round(p.x+dx*e),(int)Math.Round(p.y+dy*e));Thread.Sleep(4);}
}finally{if(fine){try{timeEndPeriod(1);}catch(Exception){}}}
SetCursorPos(x,y);}
public static void GlideTo(double nx,double ny,int ms){Glide((int)(nx*GetSystemMetrics(0)),(int)(ny*GetSystemMetrics(1)),ms);}
public static void Press(int down,int up,int n){for(int i=0;i<n;i++){mouse_event(down,0,0,0,Mine);Thread.Sleep(28);mouse_event(up,0,0,0,Mine);if(i<n-1)Thread.Sleep(70);}}
public static void Hold(int f){mouse_event(f,0,0,0,Mine);}
public static void Wheel(int notches){mouse_event(0x0800,0,0,-120*notches,Mine);}
static bool Top(IntPtr h){return (GetWindowLong(h,-20)&0x8)!=0;}
// A window a person would call "an app": visible, titled, not a tool strip, not hidden by Windows.
static bool App(IntPtr h){return !IsIconic(h)&&Shown(h);}
// The same, minimized ones included.
static bool Shown(IntPtr h){
if(!IsWindowVisible(h)||GetWindowTextLength(h)==0)return false;
int ex=GetWindowLong(h,-20);if((ex&0x80)!=0||(ex&0x08000000)!=0)return false;
int cloaked=0;try{DwmGetWindowAttribute(h,14,out cloaked,4);}catch(Exception){}
if(cloaked!=0)return false;
StringBuilder c=new StringBuilder(64);GetClassName(h,c,64);string n=c.ToString();
return n!="Progman"&&n!="WorkerW"&&n!="Shell_TrayWnd";}
// Menus and popups open on top of a window: a right-click menu, a dropdown, a flyout. Each is a window of its own
// that sits above the app's, so what is in it is read as well. Nearest the front first, three at most.
public static bool Pop(string cls,bool sameApp){return cls!="tooltips_class32"&&cls!="Shell_TrayWnd"&&cls!="Progman"&&cls!="WorkerW"&&(cls=="#32768"||sameApp);}
public static long[] Pops(long h,long[] own){
List<long> r=new List<long>();if(h==0)return r.ToArray();if(own==null)own=new long[0];
uint pid;GetWindowThreadProcessId(new IntPtr(h),out pid);
EnumWindows(delegate(IntPtr w,IntPtr l){
long v=w.ToInt64();if(v==h)return false;
if(!IsWindowVisible(w)||Array.IndexOf(own,v)>=0)return true;
int cloaked=0;try{DwmGetWindowAttribute(w,14,out cloaked,4);}catch(Exception){}
if(cloaked!=0)return true;
R b;if(!GetWindowRect(w,out b)||b.r-b.l<8||b.b-b.t<8)return true;
StringBuilder c=new StringBuilder(64);GetClassName(w,c,64);
uint p;GetWindowThreadProcessId(w,out p);
if(Pop(c.ToString(),p==pid)){r.Add(v);if(r.Count>=3)return false;}
return true;},IntPtr.Zero);
return r.ToArray();}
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
// The window the user is working in: the one in front, or the next one down when Sky Cloud's own bar is in front.
public static long Front(long[] own){
if(own==null)own=new long[0];
long f=GetForegroundWindow().ToInt64();
if(f!=0&&Array.IndexOf(own,f)<0)return f;
foreach(long h in Wins()){if(Array.IndexOf(own,h)<0)return h;}
return 0;}
// Keys must never land in Sky Cloud's own bar: the keyboard goes back to the window the user was in.
public static void Away(long[] own){
if(own==null)own=new long[0];
if(Array.IndexOf(own,GetForegroundWindow().ToInt64())<0)return;
long[] w=Wins();long pick=0;
foreach(long h in w){if(Array.IndexOf(own,h)>=0)continue;if(!Top(new IntPtr(h))){pick=h;break;}if(pick==0)pick=h;}
if(pick!=0){Focus(new IntPtr(pick));Thread.Sleep(120);}}
// A window's title, and whether it is a dialog box.
public static string Info(long h){if(h==0)return ((char)9).ToString();IntPtr p=new IntPtr(h);StringBuilder s=new StringBuilder(160);GetWindowText(p,s,160);StringBuilder c=new StringBuilder(64);GetClassName(p,c,64);return s.ToString().Replace((char)9,' ')+((char)9).ToString()+(c.ToString()=="#32770"?"dialog":"");}
static string Name(IntPtr h){StringBuilder s=new StringBuilder(200);GetWindowText(h,s,200);return s.ToString().Replace((char)9,' ').Replace((char)10,' ').Replace((char)13,' ');}
// Every app window, front to back: its title and how it is shown, one to a line.
public static string List(long[] own){
if(own==null)own=new long[0];
StringBuilder o=new StringBuilder();int n=0;
EnumWindows(delegate(IntPtr h,IntPtr l){
if(Array.IndexOf(own,h.ToInt64())>=0||!Shown(h))return true;
if(n++>=30)return false;
if(o.Length>0)o.Append((char)10);
o.Append(Name(h));o.Append(IsIconic(h)?" (minimized)":IsZoomed(h)?" (maximized)":"");
return true;},IntPtr.Zero);
return o.ToString();}
// The window whose title holds these words, the nearest to the front first; with no words, the window in front. 0 when there is none.
public static long Find(string want,long[] own){
if(own==null)own=new long[0];
if(want==null||want.Trim().Length==0)return Front(own);
string w=want.Trim().ToLowerInvariant();long hit=0;
EnumWindows(delegate(IntPtr h,IntPtr l){
if(Array.IndexOf(own,h.ToInt64())>=0||!Shown(h))return true;
if(Name(h).ToLowerInvariant().IndexOf(w)>=0){hit=h.ToInt64();return false;}
return true;},IntPtr.Zero);
return hit;}
// Arranges one window and gives back its title ("" when there is no such window). Halves use the
// part of the screen the taskbar leaves free.
public static string Place(long handle,string op){
if(handle==0)return "";
IntPtr h=new IntPtr(handle);string name=Name(h);
if(op=="minimize"){ShowWindow(h,6);return name;}
if(op=="close"){PostMessage(h,0x0010,IntPtr.Zero,IntPtr.Zero);return name;}
if(op=="maximize"){ShowWindow(h,3);Focus(h);return name;}
if(op=="restore"){ShowWindow(h,9);Focus(h);return name;}
if(op=="left"||op=="right"){
R a;if(!SystemParametersInfo(0x0030,0,out a,0)){a.l=0;a.t=0;a.r=GetSystemMetrics(0);a.b=GetSystemMetrics(1);}
int w=(a.r-a.l)/2;
ShowWindow(h,9);Thread.Sleep(60);
MoveWindow(h,op=="left"?a.l:a.l+w,a.t,w,a.b-a.t,true);}
Focus(h);return name;}
// What opening something led to: 2 a window that was not there "before" (brought to the front), 1 another of the
// user's windows came to the front (the app was already open), 0 nothing was seen in the time given.
public static int Fresh(long[] before,long was,long[] own,int tries){
if(before==null)before=new long[0];if(own==null)own=new long[0];
for(int i=0;i<tries;i++){
Thread.Sleep(120);
foreach(long h in Wins()){if(Array.IndexOf(before,h)<0&&Array.IndexOf(own,h)<0){Focus(new IntPtr(h));return 2;}}
long f=GetForegroundWindow().ToInt64();
if(i>=1&&f!=0&&f!=was&&Array.IndexOf(own,f)<0)return 1;
}
return 0;}
}
'@};[W]::SetProcessDPIAware()|Out-Null;
if(-not $global:skyU){$global:skyU='off';try{Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes,WindowsBase -ErrorAction Stop;try{Add-Type -AssemblyName System.Xaml -ErrorAction Stop}catch{};$ra=@([AppDomain]::CurrentDomain.GetAssemblies()|Where-Object{$_.GetName().Name -in 'UIAutomationClient','UIAutomationTypes','WindowsBase','System.Xaml'}|ForEach-Object{$_.Location});Add-Type -ReferencedAssemblies $ra -ErrorAction Stop -TypeDefinition @'
using System;using System.Text;using System.Threading;using System.Collections.Generic;using System.Runtime.InteropServices;using System.Windows.Automation;
public class U{
[StructLayout(LayoutKind.Sequential)]public struct PT{public int x;public int y;}
[DllImport("user32.dll")]static extern IntPtr WindowFromPoint(PT p);
[DllImport("user32.dll")]static extern IntPtr GetAncestor(IntPtr h,uint f);
[DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")]static extern int GetSystemMetrics(int i);
// Lower case letters and digits, single spaces: how names are compared.
public static string Norm(string s){
if(s==null)return "";
StringBuilder b=new StringBuilder();bool gap=false;
foreach(char ch in s.ToLowerInvariant()){if(char.IsLetterOrDigit(ch)){if(gap&&b.Length>0)b.Append(' ');gap=false;b.Append(ch);}else gap=true;}
return b.ToString();}
// 3: the same name. 2: the wanted words open the name ("Italic" for "Italic (Ctrl+I)", "Downloads" for "Downloads
// (pinned)"), or are a long name cut short in a list. 1: a loose fit: the words come later in a longer name ("chat" in
// "New chat" or "Search or start a new chat"), or the name is part of a longer description. 0: unrelated.
public static int Score(string name,string want){
if(name.Length==0||want.Length==0)return 0;
if(name==want)return 3;
if((" "+name+" ").IndexOf(" "+want+" ")>=0)return name.StartsWith(want+" ")?2:1;
if(want.Length>=12&&name.StartsWith(want))return 2;
if(name.Length>=3&&(" "+want+" ").IndexOf(" "+name+" ")>=0)return 1;
return 0;}
static bool Hot(ControlType t){return t==ControlType.Button||t==ControlType.MenuItem||t==ControlType.TabItem||t==ControlType.ListItem||t==ControlType.Hyperlink||t==ControlType.CheckBox||t==ControlType.RadioButton||t==ControlType.ComboBox||t==ControlType.TreeItem||t==ControlType.SplitButton||t==ControlType.Edit||t==ControlType.DataItem;}
static bool Shell(ControlType t){return t==ControlType.Window||t==ControlType.Pane||t==ControlType.TitleBar||t==ControlType.Document;}
static string Label(string name,ControlType t){
if(name==null)name="";
name=name.Replace((char)9,' ').Replace((char)10,' ').Replace((char)13,' ');
if(name.Length>60)name=name.Substring(0,60);
string k=t==null?"":t.ProgrammaticName;int i=k.LastIndexOf('.');if(i>=0)k=k.Substring(i+1);
string q=((char)34).ToString();
return q+name+q+" ("+k.ToLowerInvariant()+")";}
// What kind of thing a control is, in one word the model can count by ("the first item", "the Send button").
static string Kind(ControlType t){
if(t==ControlType.Button||t==ControlType.SplitButton)return "button";
if(t==ControlType.ListItem||t==ControlType.DataItem||t==ControlType.TreeItem)return "item";
if(t==ControlType.Edit||t==ControlType.ComboBox||t==ControlType.Document)return "box";
if(t==ControlType.MenuItem)return "menu";
if(t==ControlType.TabItem)return "tab";
if(t==ControlType.Hyperlink)return "link";
if(t==ControlType.CheckBox||t==ControlType.RadioButton)return "check";
return "other";}
// How good a match is, or -1 when it does not count. An exact name wins anywhere in the window; a name the
// words open counts too (far from the spot it is only a candidate, see Aim); a loose fit counts only right
// next to the spot, and never against something pressable the spot is already on (also see Aim).
public static double Rank(int score,bool hot,double d,int sw){
if(score<=0)return -1;
if(score==1&&d>sw*0.09)return -1;
return score*100000+(hot?50000:0)-d;}
public static bool Far(int score,double d,int sw){return score==2&&d>sw*0.2;}
static Condition Actionable(){
ControlType[] kinds=new ControlType[]{ControlType.Button,ControlType.MenuItem,ControlType.TabItem,ControlType.ListItem,ControlType.Hyperlink,ControlType.CheckBox,ControlType.RadioButton,ControlType.ComboBox,ControlType.TreeItem,ControlType.SplitButton,ControlType.Edit,ControlType.DataItem,ControlType.Document};
Condition[] any=new Condition[kinds.Length];
for(int i=0;i<kinds.Length;i++)any[i]=new PropertyCondition(AutomationElement.ControlTypeProperty,kinds[i]);
return new AndCondition(new PropertyCondition(AutomationElement.IsOffscreenProperty,false),new PropertyCondition(AutomationElement.IsEnabledProperty,true),new OrCondition(any));}
static string[] Out(double x,double y,string how,string label,string more){return new string[]{((int)x).ToString(),((int)y).ToString(),how,label,more};}
// The middle of a control, or the spot Windows says is safe to click on it.
static string[] Middle(AutomationElement e,System.Windows.Rect r,string how,string label){
double cx=r.X+r.Width/2,cy=r.Y+r.Height/2;
try{System.Windows.Point p;if(e.TryGetClickablePoint(out p)&&p.X>=r.X&&p.X<=r.X+r.Width&&p.Y>=r.Y&&p.Y<=r.Y+r.Height){cx=p.X;cy=p.Y;}}catch(Exception){}
return Out(cx,cy,how,label,"");}
// Every control on show in one window, read in one go. A window that takes too long is skipped.
static void All(IntPtr h,List<AutomationElement> into,int ms){All(h,into,ms,false);}
// deep also reads what each control holds (its value), for reading a window's text.
static void All(IntPtr h,List<AutomationElement> into,int ms,bool deep){All(h,into,ms,deep,null);}
// only: ask the window for just these controls, which is much quicker in apps that hold thousands (a web page, a chat app).
static void All(IntPtr h,List<AutomationElement> into,int ms,bool deep,Condition only){End(Begin(h,deep,only),into,ms);}
class Job{public List<AutomationElement> got=new List<AutomationElement>();public Thread t;}
// Starts reading a window on a thread of its own, so two readings of it can run side by side.
static Job Begin(IntPtr h,bool deep,Condition only){
Job j=new Job();
j.t=new Thread(delegate(){
try{
AutomationElement root=AutomationElement.FromHandle(h);
CacheRequest cr=new CacheRequest();
cr.Add(AutomationElement.NameProperty);cr.Add(AutomationElement.ControlTypeProperty);cr.Add(AutomationElement.BoundingRectangleProperty);cr.Add(AutomationElement.IsEnabledProperty);
if(deep){cr.Add(AutomationElement.IsPasswordProperty);cr.Add(ValuePattern.ValueProperty);}
using(cr.Activate()){
AutomationElementCollection c=root.FindAll(TreeScope.Descendants,only!=null?only:new PropertyCondition(AutomationElement.IsOffscreenProperty,false));
lock(j.got){foreach(AutomationElement e in c)j.got.Add(e);}
}
}catch(Exception){}
});
j.t.IsBackground=true;j.t.Start();
return j;}
// What a reading found, when it finished within the time left for it.
static void End(Job j,List<AutomationElement> into,int ms){if(j.t.Join(ms<1?1:ms)){lock(j.got){into.AddRange(j.got);}}}
// Plain words and pictures on show: a web page often makes these pressable without telling Windows they are controls.
static Condition Words(){
return new AndCondition(new PropertyCondition(AutomationElement.IsOffscreenProperty,false),new OrCondition(new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Text),new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Image)));}
// What can be acted on in a window right now: each control's name, what kind of thing it is and its middle on a
// 0-1000 grid of the screen, top to bottom, left to right. The model reads this instead of guessing positions
// from a picture. A box with no name is listed too: it can still be typed into. Short plain words and named
// pictures are listed after the controls as "text" and "image", unless they are only a control's own label.
public static string Look(long h,int max){return Look(h,null,max);}
// pops: menus and popups open on top of the window. What is in them is listed first and marked "top".
public static string Look(long h,long[] pops,int max){
try{
if(h==0)return "";
int sw=GetSystemMetrics(0),sh=GetSystemMetrics(1);
List<long> wins=new List<long>();
if(pops!=null)foreach(long p in pops){if(p!=0&&p!=h)wins.Add(p);}
wins.Add(h);
List<KeyValuePair<long,string>> rows=new List<KeyValuePair<long,string>>();
Dictionary<string,bool> seen=new Dictionary<string,bool>();
string q=((char)34).ToString();
foreach(long win in wins){
bool top=win!=h;
// The controls and the plain words are read side by side; the words get what time is left.
System.Diagnostics.Stopwatch clock=System.Diagnostics.Stopwatch.StartNew();
Job controls=Begin(new IntPtr(win),false,Actionable()),plain=Begin(new IntPtr(win),false,Words());
List<AutomationElement> all=new List<AutomationElement>();
End(controls,all,top?500:2500);
int made=all.Count;
End(plain,all,(int)Math.Max(120,(top?600:1300)-clock.ElapsedMilliseconds));
List<System.Windows.Rect> rects=new List<System.Windows.Rect>();List<string> names=new List<string>();
int at=0,words=0;
foreach(AutomationElement c in all){
bool word=at++>=made;
string name;ControlType t;System.Windows.Rect r;
try{name=c.Cached.Name;t=c.Cached.ControlType;r=c.Cached.BoundingRectangle;}catch(Exception){continue;}
if(r.IsEmpty||r.Width<4||r.Height<4)continue;
string kind=word?(t==ControlType.Image?"image":"text"):Kind(t);
// The page of a browser or the body of a document is not something to press; a small text area is.
if(t==ControlType.Document&&(r.Width>sw*0.6&&r.Height>sh*0.5))continue;
if(name==null)name="";
name=name.Replace((char)9,' ').Replace((char)10,' ').Replace((char)13,' ').Replace((char)34,(char)39).Trim();
if(name.Length==0&&kind!="box")continue;
double cx=r.X+r.Width/2,cy=r.Y+r.Height/2;
if(cx<0||cy<0||cx>=sw||cy>=sh)continue;
if(word){
// A sentence is not something to press, and a control's own label is already listed as that control.
if(name.Length<2||name.Length>48||r.Height>sh*(kind=="image"?0.45:0.12)||words>=110)continue;
string nm=" "+Norm(name)+" ";bool label=nm.Length<3;
for(int i=0;i<rects.Count&&!label;i++){if(rects[i].Contains(cx,cy)&&names[i].IndexOf(nm)>=0)label=true;}
if(label)continue;
}else{rects.Add(r);names.Add(" "+Norm(name)+" ");}
if(name.Length>40)name=name.Substring(0,40).Trim();
int gx=(int)(cx*1000/sw),gy=(int)(cy*1000/sh);
string key=Norm(name)+"/"+(gx/20)+"/"+(gy/20);
if(seen.ContainsKey(key))continue;
seen[key]=true;
if(word)words++;
rows.Add(new KeyValuePair<long,string>((top?0L:100000000L)+(long)(gy/12)*10000+gx,q+name+q+" "+kind+" "+gx+","+gy+(top?" top":"")));
}
}
rows.Sort(delegate(KeyValuePair<long,string> a,KeyValuePair<long,string> b){return a.Key.CompareTo(b.Key);});
StringBuilder o=new StringBuilder();int n=0;
foreach(KeyValuePair<long,string> k in rows){if(n++>=max||o.Length>12000)break;if(o.Length>0)o.Append("; ");o.Append(k.Value);}
return o.ToString();
}catch(Exception){return "";}}
static string Flat(string s,int max){
if(s==null)return "";
s=s.Replace((char)9,' ').Replace((char)10,' ').Replace((char)13,' ').Trim();
return s.Length>max?s.Substring(0,max):s;}
// Where the keyboard is right now: its kind (secret = a password box, text = something that takes typing,
// other = anything else), the control's label, and what it holds ("?" when Windows cannot say).
public static string[] Field(){
string[] r=new string[]{"unknown","","?"};
Thread t=new Thread(delegate(){
try{
AutomationElement e=AutomationElement.FocusedElement;if(e==null){lock(r){r[0]="other";}return;}
ControlType ct=e.Current.ControlType;string label=Label(e.Current.Name,ct);
if(e.Current.IsPassword){lock(r){r[0]="secret";r[1]=label;}return;}
bool edit=ct==ControlType.Edit||ct==ControlType.Document||ct==ControlType.ComboBox;
string val=null;object p;
if(e.TryGetCurrentPattern(ValuePattern.Pattern,out p)){ValuePattern v=(ValuePattern)p;if(!v.Current.IsReadOnly)edit=true;val=v.Current.Value;}
else if(e.TryGetCurrentPattern(TextPattern.Pattern,out p)){val=((TextPattern)p).DocumentRange.GetText(4000);}
lock(r){r[0]=edit?"text":"other";r[1]=label;r[2]=val==null?"?":Flat(val,4000);}
}catch(Exception){}
});
t.IsBackground=true;t.Start();t.Join(700);
lock(r){return new string[]{r[0],r[1],r[2]};}
}
// The words in a window, top to bottom: labels, list rows, and what text boxes hold. Password boxes are skipped.
// Read from Windows itself, so small print is exact and nothing has to be on show at a readable size.
public static string Read(long h,int max){
try{
if(h==0)return "";
int sw=GetSystemMetrics(0),sh=GetSystemMetrics(1);
List<AutomationElement> all=new List<AutomationElement>();
All(new IntPtr(h),all,1200,true);
List<KeyValuePair<long,string>> rows=new List<KeyValuePair<long,string>>();
Dictionary<string,bool> seen=new Dictionary<string,bool>();
foreach(AutomationElement c in all){
string name;ControlType t;System.Windows.Rect r;string val="";
try{
name=c.Cached.Name;t=c.Cached.ControlType;r=c.Cached.BoundingRectangle;
object pw=c.GetCachedPropertyValue(AutomationElement.IsPasswordProperty);
if(pw is bool&&(bool)pw)continue;
object v=c.GetCachedPropertyValue(ValuePattern.ValueProperty,true);
if(v is string)val=(string)v;
}catch(Exception){continue;}
if(t==ControlType.Window||t==ControlType.Pane||t==ControlType.TitleBar||t==ControlType.ScrollBar||t==ControlType.Thumb||r.IsEmpty)continue;
bool big=t==ControlType.Document||t==ControlType.Edit;
if(big&&val.Length==0){try{object p;if(c.TryGetCurrentPattern(TextPattern.Pattern,out p))val=((TextPattern)p).DocumentRange.GetText(max);}catch(Exception){}}
name=Flat(name,200);val=Flat(val,big?max:300);
string text=val.Length==0||val==name?name:(name.Length==0?val:name+": "+val);
if(text.Length==0||seen.ContainsKey(text))continue;
seen[text]=true;
double cx=r.X+r.Width/2,cy=r.Y+r.Height/2;
int gx=(int)(cx*1000/sw),gy=(int)(cy*1000/sh);
rows.Add(new KeyValuePair<long,string>((long)(gy/12)*10000+gx,text));
}
rows.Sort(delegate(KeyValuePair<long,string> a,KeyValuePair<long,string> b){return a.Key.CompareTo(b.Key);});
StringBuilder o=new StringBuilder();
foreach(KeyValuePair<long,string> k in rows){if(o.Length+k.Value.Length>max)break;if(o.Length>0)o.Append((char)10);o.Append(k.Value);}
return o.ToString();
}catch(Exception){return "";}}
// Where to really click. The model gives a rough spot and the name of the thing; Windows knows where
// each named control is. Returns x, y in screen pixels, how it was aimed, what is there, and nearby names.
public static string[] Aim(double nx,double ny,string want,long[] own){
int sw=GetSystemMetrics(0),sh=GetSystemMetrics(1);int x=(int)(nx*sw),y=(int)(ny*sh);
string under="";bool onHot=false;
try{
string w=Norm(want);
PT p;p.x=x;p.y=y;
IntPtr top=GetAncestor(WindowFromPoint(p),2);
if(top==IntPtr.Zero||(own!=null&&Array.IndexOf(own,top.ToInt64())>=0))return Out(x,y,"point","","");
AutomationElement e=null;
try{e=AutomationElement.FromPoint(new System.Windows.Point(x,y));}catch(Exception){}
// The thing under the spot and what it sits in: a name that fits one of the nearest three is the answer. A little
// further up, a row or button the spot is inside of is remembered: the spot is on something that can be pressed.
for(int up=0;up<7&&e!=null;up++){
string name=e.Current.Name;ControlType t=e.Current.ControlType;System.Windows.Rect r=e.Current.BoundingRectangle;
bool small=!r.IsEmpty&&r.Width<=640&&r.Height<=220;
if(up==0)under=Label(name,t);
// A row can be as wide as the window; what marks it as one thing to press is that it is not tall.
if(!r.IsEmpty&&r.Height<=220&&Hot(t)&&name!=null&&name.Trim().Length>0){if(!onHot&&up>0)under=Label(name,t);onHot=true;}
if(up<3){
bool match=w.Length==0?up==0:Score(Norm(name),w)>0&&(up==0||small);
if(match){if(small&&Hot(t))return Middle(e,r,"on",Label(name,t));return Out(x,y,"on",Label(name,t),"");}
}
if(w.Length==0||onHot)break;
try{e=TreeWalker.ControlViewWalker.GetParent(e);}catch(Exception){e=null;}
}
if(w.Length==0)return Out(x,y,"point",under,"");
List<AutomationElement> all=new List<AutomationElement>();
All(top,all,650);
IntPtr fg=GetForegroundWindow();
if(fg!=IntPtr.Zero&&fg!=top&&(own==null||Array.IndexOf(own,fg.ToInt64())<0))All(fg,all,400);
AutomationElement best=null;System.Windows.Rect bestRect=new System.Windows.Rect();double bestRank=-1;string bestLabel="";bool bestFar=false;int far=0;
List<KeyValuePair<double,string>> near=new List<KeyValuePair<double,string>>();
foreach(AutomationElement c in all){
string name;ControlType t;System.Windows.Rect r;
try{if(!c.Cached.IsEnabled)continue;name=c.Cached.Name;t=c.Cached.ControlType;r=c.Cached.BoundingRectangle;}catch(Exception){continue;}
if(name==null||name.Length==0||r.IsEmpty||r.Width<2||r.Height<2)continue;
if(Shell(t)||(r.Width>sw*0.6&&r.Height>sh*0.5))continue;
double cx=r.X+r.Width/2,cy=r.Y+r.Height/2;
if(cx<0||cy<0||cx>=sw||cy>=sh)continue;
double d=Math.Sqrt((cx-x)*(cx-x)+(cy-y)*(cy-y));
int s=Score(Norm(name),w);
if(s==0){if(Hot(t)&&name.Length<=40)near.Add(new KeyValuePair<double,string>(d,name));continue;}
// A loose fit elsewhere does not pull a click off a row or button the spot is already on.
if(s==1&&onHot)continue;
double rank=Rank(s,Hot(t),d,sw);
if(rank<0)continue;
bool isFar=Far(s,d,sw);if(isFar)far++;
if(rank>bestRank){bestRank=rank;best=c;bestRect=r;bestLabel=Label(name,t);bestFar=isFar;}
}
// A name that merely contains the words, far from the spot, is taken only when it is the one such control and the
// spot itself is not on something else that can be pressed: "chat" must not send a click meant for a chat to "Search or start a new chat".
if(best!=null&&!(bestFar&&(onHot||far>1)))return Middle(best,bestRect,"found",bestLabel);
near.Sort(delegate(KeyValuePair<double,string> a,KeyValuePair<double,string> b){return a.Key.CompareTo(b.Key);});
StringBuilder names=new StringBuilder();int n=0;
foreach(KeyValuePair<double,string> k in near){if(n++>=10)break;if(names.Length>0)names.Append(", ");names.Append(k.Value.Replace((char)9,' ').Replace((char)10,' ').Replace((char)13,' '));}
// A control of that name is somewhere else, and the spot is on a different one: that is the wrong place ("else"),
// not a place to press. With no such name anywhere, the words were a description and the spot stands ("miss").
return Out(x,y,best!=null&&onHot?"else":"miss",under,names.ToString());
}catch(Exception){}
return Out(x,y,"point",under,"");}
}
'@;$global:skyU='ok'}catch{$global:skyU='off: '+$_.Exception.Message}};` : "";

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
// The mouse, keyboard and window code (WIN32) is sent to a PowerShell once; after that each action is a few
// hundred bytes instead of thirty thousand.
const viaShell = (script, ms) => new Promise((res, rej) => {
  let child;
  try { child = shell ?? (shell = startShell()); } catch { shellFails++; return rej(new ShellDown(false)); }
  const ready = child.primed === true;
  const job = { child, res: (out) => { child.primed = true; res(out); }, rej, sent: false, timer: setTimeout(() => child.kill(), ready ? ms : ms + 40000) };
  current = job;
  child.stdin.write(Buffer.from(ready ? script : WIN32 + script, "utf8").toString("base64") + "\n", (e) => { if (!e) job.sent = true; });
});
const psOnce = (script) => new Promise((res, rej) => {
  execFile(SHELL, ["-NoProfile", "-NonInteractive", "-Command", script], { maxBuffer: 64 << 20, windowsHide: true }, (e, out, err) => e ? rej(new Error(String(err || e.message).slice(0, 400))) : res(out.trim()));
});
async function runScript(script, ms) {
  if (shellFails < 3) {
    // A step that never reached the open PowerShell is safe to run the slow way; one that did is not run twice.
    try { return await viaShell(script, ms); } catch (e) { if (!(e instanceof ShellDown) || e.sent) throw e; }
  }
  return psOnce(WIN32 + script);
}
/** Runs PowerShell, one script at a time. */
function ps(script, ms = 20000) {
  if (!canShell) return Promise.reject(new Error("Screen control currently supports Windows only"));
  const run = chain.then(() => runScript(script, ms));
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

/** What open_url may open: web addresses, and links that only ever open an app at a place (never a file or a command). */
const LINK = /^(https?:\/\/[^\s]+|(mailto|tel|sms|whatsapp|tg|msteams|zoommtg|spotify|bingmaps|ms-settings|ms-clock|ms-photos|ms-calculator|onenote):[^\s"<>|\u0000-\u001f]{1,580})$/i;
/** Folders people ask for by name. */
const FOLDERS = { desktop: "Desktop", documents: "MyDocuments", "my documents": "MyDocuments", pictures: "MyPictures", photos: "MyPictures", music: "MyMusic", videos: "MyVideos", home: "UserProfile", "user folder": "UserProfile" };
const EXPLORER = /^(file ?explorer|windows explorer|explorer|files|my files|this pc|my computer)$/i;

/** Sky Cloud's own tools (files, commands, the clipboard, window layout) answer only to the AURA desktop app, never to a web page. */
const SKY_TOOLS = ["files", "run", "clip", "window"];
/** Files that hold keys, passwords or sign-ins: never read, written or moved. */
const SECRET_FILE = /(^|[\\/])\.(ssh|aws|gnupg|kube|azure|docker)([\\/]|$)|wallet|credential|passw(or)?d|(^|[\\/])\.env(\.[\w-]+)?$|id_(rsa|ed25519|ecdsa)|\.(pem|pfx|p12|kdbx|ppk)$|[\\/](login data|cookies|web data)$|keychain/i;
const ALIASES = { "my documents": "documents", docs: "documents", document: "documents", photos: "pictures", images: "pictures", download: "downloads", "user folder": "home", user: "home", "~": "home" };
let known = null;
/** The user's own folders, wherever Windows really keeps them (OneDrive may have moved Desktop and Documents). */
async function knownFolders() {
  if (known) return known;
  const home = os.homedir();
  known = { home, desktop: path.join(home, "Desktop"), documents: path.join(home, "Documents"), downloads: path.join(home, "Downloads"), pictures: path.join(home, "Pictures"), music: path.join(home, "Music"), videos: path.join(home, "Videos") };
  if (isWin) {
    try {
      const out = await ps("$d=@('Desktop','MyDocuments','MyPictures','MyMusic','MyVideos')|ForEach-Object{[Environment]::GetFolderPath($_)};$dl=try{(New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path}catch{''};(@($d)+$dl) -join [char]9", 15000);
      const [desktop, documents, pictures, music, videos, downloads] = out.split("\t").map((v) => v.trim());
      for (const [k, v] of Object.entries({ desktop, documents, pictures, music, videos, downloads })) if (v) known[k] = v;
    } catch { /* the usual places stand */ }
  }
  return known;
}
/** Why a real location may not be touched, or "". */
function offLimits(abs) {
  if (SECRET_FILE.test(abs)) return "Files that hold keys, passwords or sign-ins are left alone.";
  if (!isWin) return "";
  const low = abs.toLowerCase();
  const roots = [process.env.SystemRoot || "C:\\Windows", process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.ProgramData].filter(Boolean).map((r) => path.resolve(r).toLowerCase());
  if (roots.some((r) => low === r || low.startsWith(r + path.sep)) || /\\appdata(\\|$)/.test(low) || /^[a-z]:\\(\$recycle\.bin|system volume information|recovery|boot)(\\|$)/.test(low)) return "Windows' own folders and app data are left alone. Work in the user's folders.";
  return "";
}
/** A path from Sky Cloud as a real location: a full path, or one that starts with one of the user's folders by name. */
async function place(p) {
  const raw = String(p || "").trim().replace(/^~(?=[\\/]|$)/, "Home");
  if (!raw) throw new Error("No path was given.");
  let abs;
  if (/^[a-z]:[\\/]/i.test(raw) || (!isWin && raw.startsWith("/"))) abs = path.resolve(raw);
  else {
    const folders = await knownFolders();
    const [head, ...rest] = raw.split(/[\\/]+/).filter(Boolean);
    const key = String(head || "").toLowerCase(), base = folders[ALIASES[key] ?? key];
    if (!base) throw new Error(`"${raw}" is not a full path. Give a full path (C:\\...) or start with Desktop, Documents, Downloads, Pictures, Music, Videos or Home.`);
    abs = path.resolve(base, ...rest);
  }
  const why = offLimits(abs);
  if (why) throw new Error(why);
  return abs;
}
const exists = (p) => fs.stat(p).then((st) => st, () => null);
const size = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`);
const when = (d) => { const z = (v) => String(v).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; };
const SKIP_DIRS = /^(node_modules|appdata|\$recycle\.bin|system volume information|__pycache__|\..*)$/i;

/** Files whose name holds the words (or fits the * pattern), newest first. Looks through folders within a time and size limit. */
async function findFiles(want, roots) {
  const esc = String(want).trim().replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  const rule = new RegExp(/[*?]/.test(want) ? `^${esc}$` : esc, "i");
  const hits = [], queue = roots.map((r) => ({ dir: r, depth: 0 })), until = Date.now() + 20000;
  let seen = 0;
  while (queue.length && seen < 60000 && hits.length < 400 && Date.now() < until) {
    const { dir, depth } = queue.shift();
    let items;
    try { items = await fs.readdir(dir, { withFileTypes: true }); } catch { continue; }
    for (const it of items) {
      seen++;
      const full = path.join(dir, it.name);
      if (it.isDirectory()) { if (depth < 7 && !SKIP_DIRS.test(it.name)) queue.push({ dir: full, depth: depth + 1 }); }
      if (rule.test(it.name) && !offLimits(full)) hits.push({ full, dir: it.isDirectory() });
    }
  }
  const rows = [];
  for (const h of hits) { const st = await exists(h.full); if (st) rows.push({ ...h, st }); }
  rows.sort((a, b) => b.st.mtimeMs - a.st.mtimeMs);
  if (!rows.length) return `Nothing with "${want}" in its name was found${queue.length ? " in the time allowed; name a folder in path to look deeper" : ""}.`;
  return `${rows.length} found, newest first${rows.length > 40 ? " (the first 40)" : ""}:\n` + rows.slice(0, 40).map((r) => `${r.full}  ${r.dir ? "[folder]" : size(r.st.size)}  ${when(r.st.mtime)}`).join("\n");
}

/** Top-level organization only: links, hidden/private files and folders never enter the plan. */
async function fileDigest(file) {
  const hash = crypto.createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}
async function organizeFiles(source, destination) {
  const src = await fs.realpath(source);
  if (offLimits(src)) throw new Error(offLimits(src));
  const entries = await fs.readdir(src, { withFileTypes: true });
  if (entries.length > 2000) throw new Error("This folder has more than 2000 entries. Choose a smaller folder; nothing was moved.");
  const groups = { Images: /^(png|jpe?g|gif|webp|svg|bmp|heic|tiff?)$/i, Documents: /^(pdf|docx?|odt|rtf|txt|md)$/i, Spreadsheets: /^(xlsx?|csv|ods)$/i, Presentations: /^(pptx?|odp)$/i, Audio: /^(mp3|wav|m4a|flac|ogg)$/i, Video: /^(mp4|mov|mkv|avi|webm)$/i, Archives: /^(zip|7z|rar|tar|gz)$/i, Code: /^(js|ts|jsx|tsx|py|java|c|cpp|h|cs|html|css|json|sql|rs|go)$/i };
  const plan = entries.filter((e) => e.isFile() && !e.name.startsWith(".") && !offLimits(path.join(src, e.name))).map((e) => {
    const ext = path.extname(e.name).slice(1).toLowerCase();
    const group = Object.entries(groups).find(([, rule]) => rule.test(ext))?.[0] || (ext && /^[a-z0-9]{1,16}$/.test(ext) ? ext.toUpperCase() + " Files" : "Other");
    return { name: e.name, group };
  }).sort((a, b) => a.name.localeCompare(b.name));
  if (!destination) return `organization preview: ${plan.length} eligible files; folders, hidden/private files and links excluded. Set to to the source folder or another destination to apply.\n` + plan.map((e) => `${e.name} -> ${e.group}/${e.name}`).join("\n");
  await fs.mkdir(destination, { recursive: true });
  const dest = await fs.realpath(destination);
  if (offLimits(dest)) throw new Error(offLimits(dest));
  if (path.parse(dest).root === dest) throw new Error("Choose a user folder, not a drive root.");
  const rows = []; let moved = 0, skipped = 0, failed = 0;
  for (const e of plan) {
    const from = path.join(src, e.name), dir = path.join(dest, e.group), to = path.join(dir, e.name);
    try {
      const before = await fs.lstat(from);
      if (!before.isFile() || before.isSymbolicLink() || offLimits(await fs.realpath(from))) { skipped++; rows.push(`skipped: ${e.name} changed or is private`); continue; }
      await fs.mkdir(dir, { recursive: true });
      if (await fs.realpath(dir) !== dir || offLimits(dir)) { skipped++; rows.push(`skipped: ${e.name}; destination is redirected`); continue; }
      if (await fs.lstat(to).then(() => true, () => false)) { skipped++; rows.push(`skipped: ${e.name}; destination exists, no overwrite`); continue; }
      // Exclusive hard-link/copy prevents a race from overwriting a file created after the check.
      let copied = false;
      try { await fs.link(from, to); } catch (err) {
        if (!["EXDEV", "EPERM", "ENOTSUP", "EACCES"].includes(err.code)) throw err;
        await fs.copyFile(from, to, 1); copied = true;
      }
      if (copied && (await fileDigest(from)) !== (await fileDigest(to))) throw new Error("copy content check failed; source retained");
      const after = await fs.stat(to), unchanged = await fs.lstat(from);
      if (after.size !== before.size || unchanged.size !== before.size || unchanged.mtimeMs !== before.mtimeMs) throw new Error("source changed during move; both copies retained");
      await fs.unlink(from);
      if (await fs.lstat(from).then(() => true, () => false)) throw new Error("source remains");
      moved++; rows.push(`verified: ${e.name} -> ${to} (${after.size} bytes)`);
    } catch (err) { failed++; rows.push(`failed: ${e.name}: ${String(err.message).slice(0, 160)}`); }
  }
  return `organization ${failed || skipped ? "incomplete" : "verified"}: ${moved} moved, ${skipped} skipped, ${failed} failed. No file overwritten.\n` + rows.join("\n");
}

async function files(a) {
  const op = a.op;
  if (op === "find") {
    const k = await knownFolders();
    const roots = a.path ? [await place(a.path)] : [k.desktop, k.documents, k.downloads, k.pictures, k.music, k.videos];
    return findFiles(a.text, [...new Set(roots)]);
  }
  const p = await place(a.path), st = await exists(p);
  if (op === "organize") { if (!st?.isDirectory()) throw new Error("Organization requires an existing folder."); return organizeFiles(p, a.to ? await place(a.to) : null); }
  const missing = () => new Error(`There is nothing at ${p}. Use files find or files list to get the right name.`);
  switch (op) {
    case "list": {
      if (!st) throw missing();
      if (!st.isDirectory()) throw new Error(`${p} is a file, not a folder.`);
      const rows = [];
      for (const it of (await fs.readdir(p, { withFileTypes: true })).slice(0, 2000)) { const s2 = await exists(path.join(p, it.name)); if (s2) rows.push({ name: it.name, dir: s2.isDirectory(), st: s2 }); }
      rows.sort((x, y) => y.st.mtimeMs - x.st.mtimeMs);
      return `${p}: ${rows.length} item${rows.length === 1 ? "" : "s"}, newest first${rows.length > 120 ? " (the first 120)" : ""}\n` + rows.slice(0, 120).map((r) => `${r.name}  ${r.dir ? "[folder]" : size(r.st.size)}  ${when(r.st.mtime)}`).join("\n");
    }
    case "info": {
      if (!st) throw missing();
      const inside = st.isDirectory() ? (await fs.readdir(p).catch(() => [])).length : 0;
      return `${p}: ${st.isDirectory() ? `a folder with ${inside} item${inside === 1 ? "" : "s"}` : `a file of ${size(st.size)}`}, changed ${when(st.mtime)}, made ${when(st.birthtime)}`;
    }
    case "read": {
      if (!st) throw missing();
      if (st.isDirectory()) throw new Error(`${p} is a folder. Use files list.`);
      if (st.size > 2 * 1048576) throw new Error(`${p} is ${size(st.size)}, too big to read in one go. Open it with open_app instead.`);
      const buf = await fs.readFile(p);
      if (buf.subarray(0, 4096).includes(0)) throw new Error(`${path.basename(p)} is not a text file. Open it with open_app and use read to get its words.`);
      return buf.toString("utf8").replace(/^\uFEFF/, "").slice(0, 60000) || "(the file is empty)";
    }
    case "write": case "append": {
      if (st?.isDirectory()) throw new Error(`${p} is a folder. Give the file's own name.`);
      const text = String(a.text ?? "");
      await fs.mkdir(path.dirname(p), { recursive: true });
      if (op === "append") { await fs.appendFile(p, text); return `added ${text.length} characters to ${p}`; }
      // The earlier version is never lost for good: it goes to the Recycle Bin first.
      let kept = "";
      if (st && isWin) { try { await recycle(p); kept = "; the earlier version is in the Recycle Bin"; } catch { /* written over */ } }
      await fs.writeFile(p, text);
      return `${st ? "replaced" : "made"} ${p} (${text.length} characters, ${text.split("\n").length} lines)${kept}`;
    }
    case "mkdir": {
      if (st) return `${p} is already there`;
      await fs.mkdir(p, { recursive: true });
      return `made the folder ${p}`;
    }
    case "move": case "copy": {
      if (!st) throw missing();
      let to = await place(a.to);
      // Into a folder that is there: the name stays. Nothing is ever written over.
      if ((await exists(to))?.isDirectory()) to = path.join(to, path.basename(p));
      if (await exists(to)) throw new Error(`${to} is already there. Choose another name; nothing was changed.`);
      await fs.mkdir(path.dirname(to), { recursive: true });
      if (op === "copy") { await fs.cp(p, to, { recursive: true, errorOnExist: true, force: false }); return `copied to ${to}`; }
      try { await fs.rename(p, to); } catch (e) { if (e.code !== "EXDEV") throw e; await fs.cp(p, to, { recursive: true, errorOnExist: true, force: false }); await fs.rm(p, { recursive: true }); }
      return `moved to ${to}`;
    }
    case "delete": {
      if (!st) throw missing();
      const k = await knownFolders();
      if (Object.values(k).some((f) => path.resolve(f).toLowerCase() === p.toLowerCase()) || path.parse(p).root === p) throw new Error("That is one of the user's main folders. Sky Cloud does not delete it.");
      await recycle(p);
      return `moved ${p} to the Recycle Bin (it can be restored from there)`;
    }
    case "zip": {
      if (!st) throw missing();
      let to = await place(a.to);
      if (!/\.zip$/i.test(to)) to += ".zip";
      if (await exists(to)) throw new Error(`${to} is already there. Choose another name.`);
      if (!isWin) throw new Error("Zipping works on Windows only.");
      await ps(`Compress-Archive -LiteralPath ${q(p)} -DestinationPath ${q(to)}`, 120000);
      return `zipped into ${to}`;
    }
    case "unzip": {
      if (!st) throw missing();
      const to = a.to ? await place(a.to) : p.replace(/\.zip$/i, "") + (/\.zip$/i.test(p) ? "" : "-unzipped");
      if (await exists(to)) throw new Error(`${to} is already there. Give another folder in to.`);
      if (!isWin) throw new Error("Unzipping works on Windows only.");
      await ps(`Expand-Archive -LiteralPath ${q(p)} -DestinationPath ${q(to)}`, 120000);
      return `unzipped into ${to}`;
    }
    default: throw new Error("Unknown file job " + op);
  }
}
/** To the Recycle Bin, never gone for good: a drive that has no Recycle Bin is refused. */
async function recycle(p) {
  if (!isWin) throw new Error("The Recycle Bin is on Windows only.");
  await ps(`Add-Type -AssemblyName Microsoft.VisualBasic;$p=${q(p)};$d=New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($p));if($d.DriveType -ne 'Fixed'){throw 'That drive has no Recycle Bin, so this would be gone for good. Ask the user to delete it themselves.'};if(Test-Path -LiteralPath $p -PathType Container){[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($p,'OnlyErrorDialogs','SendToRecycleBin')}else{[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($p,'OnlyErrorDialogs','SendToRecycleBin')};'ok'`, 60000);
}

// Commands Sky Cloud started. What they print is kept (the end of it), so a long-running one can be checked on later.
const jobs = new Map();
let jobSeq = 0;
const tail = (s, n = 20000) => (s.length > n ? `[${s.length - n} earlier characters left out]\n${s.slice(-n)}` : s);
function startJob(cmd, cwd) {
  const child = isWin
    ? spawn("cmd.exe", ["/d", "/s", "/c", `"chcp 65001>nul & ${cmd}"`], { cwd, windowsHide: true, windowsVerbatimArguments: true, stdio: ["ignore", "pipe", "pipe"] })
    : spawn("sh", ["-c", cmd], { cwd, stdio: ["ignore", "pipe", "pipe"] });
  const job = { id: `j${++jobSeq}`, cmd: cmd.slice(0, 120), child, out: "", code: null, done: false };
  const add = (d) => { job.out = (job.out + d.toString("utf8")).slice(-200000); };
  child.stdout.on("data", add); child.stderr.on("data", add);
  job.ended = new Promise((res) => {
    child.on("error", (e) => { job.out += `\n${e.message}`; job.code = -1; job.done = true; res(); });
    child.on("close", (code) => { if (!job.done) { job.code = code ?? -1; job.done = true; } res(); });
  });
  jobs.set(job.id, job);
  for (const [id, j] of jobs) { if (jobs.size <= 8) break; if (j.done) jobs.delete(id); }
  return job;
}
const report = (job) => `${job.done ? `exit code ${job.code}` : `still running as ${job.id}`}\n${tail(job.out.trim()) || "(it printed nothing)"}`;
function stopJob(job) {
  if (job.done) return;
  if (isWin) execFile("taskkill", ["/pid", String(job.child.pid), "/t", "/f"], { windowsHide: true }, () => {});
  else job.child.kill();
}
async function run(a) {
  if (a.op === "output" || a.op === "stop") {
    const job = a.text ? jobs.get(a.text) : [...jobs.values()].pop();
    if (!job) throw new Error("No command started by Sky Cloud is known" + (a.text ? ` as ${a.text}` : "") + ".");
    if (a.op === "stop") { const was = job.done; stopJob(job); await Promise.race([job.ended, new Promise((r) => setTimeout(r, 3000))]); return was ? `${job.id} had already ended\n${report(job)}` : `stopped ${job.id}\n${tail(job.out.trim(), 4000)}`; }
    return report(job);
  }
  const cwd = a.cwd ? await place(a.cwd) : (await knownFolders()).home;
  if (!(await exists(cwd))?.isDirectory()) throw new Error(`The folder ${cwd} is not there. Make it with files mkdir, or give another in cwd.`);
  const job = startJob(String(a.cmd), cwd);
  const secs = a.op === "start" ? 2 : Math.max(1, Math.min(300, Number(a.secs) || 60));
  await Promise.race([job.ended, new Promise((r) => setTimeout(r, secs * 1000))]);
  if (job.done) return report(job);
  return a.op === "start"
    ? `started as ${job.id}, in ${cwd}. What it has printed so far:\n${tail(job.out.trim(), 4000) || "(nothing yet)"}\nCheck on it with run op output, end it with run op stop.`
    : `still running as ${job.id} after ${secs} seconds; it was left running. What it has printed so far:\n${tail(job.out.trim(), 6000) || "(nothing yet)"}\nCheck on it with run op output, end it with run op stop.`;
}

// Keys as presses. The written form is SendKeys' (^ Ctrl, % Alt, + Shift, {ENTER}, {TAB 3}) plus # for the
// Windows key. Each press is made with its virtual-key code, which does not depend on SendKeys and can hold
// the Windows key. Text that is not key names (rare: keys are for keys) is null and goes to SendKeys as before.
const VK = {
  ENTER: 13, ESC: 27, ESCAPE: 27, TAB: 9, SPACE: 32, BACKSPACE: 8, BS: 8, BKSP: 8, DELETE: 46, DEL: 46, INSERT: 45, INS: 45, HOME: 36, END: 35,
  PGUP: 33, PGDN: 34, UP: 38, DOWN: 40, LEFT: 37, RIGHT: 39, CAPSLOCK: 20, PRTSC: 44, APPS: 93, LWIN: 91, BREAK: 3, HELP: 47, NUMLOCK: 144, SCROLLLOCK: 145,
  ADD: 107, SUBTRACT: 109, MULTIPLY: 106, DIVIDE: 111,
};
const CHAR_VK = { " ": 32, "-": 189, "=": 187, ",": 188, ".": 190, "/": 191, ";": 186, "'": 222, "[": 219, "]": 221, "\\": 220, "`": 192, "+": 187 };
const MOD_VK = { "^": 17, "%": 18, "+": 16, "#": 91 };
function keyPlan(keys) {
  const plan = [], text = String(keys ?? "");
  const rule = /([\^%+#]*)(?:\{([^{}]+)\}|([\s\S]))/gy;
  let at = 0;
  for (let m; (m = rule.exec(text)); at = rule.lastIndex) {
    const mods = [...new Set([...m[1]].map((c) => MOD_VK[c]))];
    let vk, times = 1;
    if (m[2] !== undefined) {
      const [, name, count] = /^(.+?)(?: (\d{1,2}))?$/.exec(m[2]) ?? [];
      if (!name) return null;
      const up = name.toUpperCase();
      vk = /^F([1-9]|1\d|2[0-4])$/.test(up) ? 111 + Number(up.slice(1)) : VK[up] ?? (name.length === 1 ? charVk(name, mods) : undefined);
      times = Math.max(1, Math.min(40, Number(count) || 1));
    } else if (m[3] === "~") vk = 13;
    else vk = charVk(m[3], mods);
    if (vk === undefined) return null;
    plan.push({ mods, vk, times });
  }
  return at === text.length && plan.length ? plan : null;
}
/** A letter, a digit or a plain punctuation key as its key code. A capital or a shifted sign is not a bare key: it is text. */
function charVk(ch, mods) {
  if (/^[a-z]$/.test(ch)) return ch.toUpperCase().charCodeAt(0);
  if (/^[A-Z]$/.test(ch)) return mods.length ? ch.charCodeAt(0) : undefined;
  if (/^[0-9]$/.test(ch)) return ch.charCodeAt(0);
  if (ch === "+") { if (!mods.includes(16)) mods.push(16); return 187; }
  return CHAR_VK[ch];
}
/** PowerShell that presses the keys: by key code when every one is a known key, through SendKeys otherwise. */
function pressKeys(keys) {
  const plan = keyPlan(keys);
  if (plan) return plan.map((k) => `[W]::Tap([int[]]@(${k.mods.join(",")}),${k.vk},${k.times});`).join("");
  if (/#/.test(keys)) throw new Error(`The keys "${String(keys).slice(0, 40)}" could not be understood. Name them like ctrl+c, alt+f4, win+d, enter, tab.`);
  return `[System.Windows.Forms.SendKeys]::SendWait(${q(String(keys).replace(/\{SPACE\}/gi, " "))});`;
}

/** What a click really landed on, in words for the model, plus the spot (0-1 of the screen) for Sky Cloud's own pointer. */
function aimed(verb, want, out, strict) {
  const [x, y, how = "point", label = "", more = "", title = "", sw, sh] = String(out).split("\t");
  const named = label && !label.startsWith('""');
  if (how === "else" && !strict) throw new Error(`Nothing was pressed: that spot is on ${label || "another control"}, and "${want}" is somewhere else on the screen. Act on the one you mean by its number in the controls list, or by its name in target with no x and y.`);
  if (strict && (how === "miss" || how === "else")) throw new Error(`"${want}" is not at that place any more, so nothing was pressed${named ? ` (${label} is there now)` : ""}.${more ? ` Controls nearby: ${more}.` : ""} Use the newest controls list.`);
  const text = how === "found" ? `${verb} ${label}, found by its name`
    : how === "on" ? (named ? `${verb} ${label}` : verb)
    : how === "miss" ? `${verb} at the spot given, but nothing called "${want}" is there${named ? `; the pointer was on ${label}` : ""}.${more ? ` Controls nearby: ${more}.` : ""} Check the screen: if this was the wrong place, aim again using one of these names`
    : named ? `${verb} ${label}` : verb;
  const nx = Number(x) / Number(sw), ny = Number(y) / Number(sh);
  const result = (title ? `${text}; window in front: "${title.slice(0, 120)}"` : text).slice(0, 600);
  return nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1 ? { result, at: { nx, ny } } : { result };
}

/** What typing really did, in words for the model: where the text went and whether the field shows it. */
function typed(text, keys, out) {
  const [kind = "text", label = "", val = "?"] = String(out).split("\t");
  const flat = (v) => String(v).replace(/\s+/g, " ").trim().toLowerCase();
  const n = String(text).length, after = keys ? `, then pressed ${keys}` : "";
  const where = label && !label.startsWith('""') ? ` into ${label}` : "";
  if (kind === "unknown") return `typed ${n} chars${after}; Windows did not say which box took them, so check the newest frame`;
  if (kind === "other") return `pasted ${n} chars${after}, but the keyboard was not in a text box${label ? ` (it was on ${label})` : ""}. Check the newest frame: if the text is not there, type again and give the field's x, y and target so it is clicked first`;
  if (val === "?" || val.length >= 3900) return `typed ${n} chars${where}${after}`;
  if (flat(val).includes(flat(text).slice(0, 24))) return `typed ${n} chars${where}${after}; the field shows the text`;
  return `pasted ${n} chars${where}${after}, but the field does not show them yet (it reads "${val.slice(0, 80)}"). Check the newest frame before typing again`;
}

async function act(a) {
  if (cfg.paused) throw new Error("Companion is paused");
  if (SKY_TOOLS.includes(a.type) && a.direct !== true) throw new Error("Unknown action " + a.type);
  const X = Math.round((a.x ?? 0) * scale), Y = Math.round((a.y ?? 0) * scale);
  // Sky Cloud sends positions as 0-1 of the main screen (nx, ny); older callers send screenshot pixels.
  const frac = (v) => (typeof v === "number" && v >= 0 && v <= 1 ? v : null);
  const at = (nx, ny, x, y) => frac(nx) !== null && frac(ny) !== null ? `[W]::Go(${frac(nx)},${frac(ny)})` : `[void][W]::SetCursorPos(${x},${y})`;
  const here = at(a.nx, a.ny, X, Y);
  // Sky Cloud's own windows, so typing goes to the user's app and never into the bar.
  const own = `[long[]]@(${(Array.isArray(a.own) ? a.own : []).map(Number).filter(Number.isSafeInteger).slice(0, 4).join(",")})`;
  const front = (text, title) => (title ? `${text}; window in front: "${String(title).slice(0, 120)}"` : text);
  // How long the real pointer takes to travel to the spot (0 jumps there).
  const glide = Math.max(0, Math.min(800, Math.round(Number(a.glide) || 0)));
  // The user may still be holding Ctrl, Shift, Alt or the Windows key (the shortcut that opened Sky Cloud, for one):
  // a click or a key pressed then becomes another shortcut. It waits for them to let go, and presses nothing if they do not.
  const FREE = "$k=[W]::Clear(1500);if($k){throw ('SKY-HELD'+[char]9+$k)};";
  const hands = async (script, ms) => {
    try { return await ps(FREE + script, ms); } catch (e) {
      const held = /SKY-HELD\s*([A-Za-z+]*)/.exec(e.message);
      if (held) throw new Error(`The user is holding ${held[1] || "a modifier key"}, so nothing was pressed: it would have become a different shortcut. Wait a moment, then do this step once more.`);
      throw e;
    }
  };
  const mouse = async (down, up, n, verb) => {
    if (frac(a.nx) === null || frac(a.ny) === null) { await hands(`${here};Start-Sleep -m 60;[W]::Press(${down},${up},${n})`); return verb; }
    const want = String(a.target ?? "").slice(0, 160), strict = a.strict === true && !!want;
    const go = `[W]::Glide([int]$t[0],[int]$t[1],${glide});Start-Sleep -m 20;[W]::Press(${down},${up},${n})`;
    const out = await hands(`$t=if($global:skyU -eq 'ok'){[U]::Aim(${frac(a.nx)},${frac(a.ny)},${q(want)},${own})}else{[W]::At(${frac(a.nx)},${frac(a.ny)})};${strict ? `if($t[2] -ne 'miss' -and $t[2] -ne 'else'){${go}}` : `if($t[2] -ne 'else'){${go}}`};(@($t)+[W]::Title()+[W]::GetSystemMetrics(0)+[W]::GetSystemMetrics(1)) -join [char]9`);
    return aimed(verb, want, out, strict);
  };
  switch (a.type) {
    case "click": return mouse(2, 4, 1, "clicked");
    case "double_click": return mouse(2, 4, 2, "double-clicked");
    case "right_click": return mouse(8, 16, 1, "right-clicked");
    case "type": {
      // With a position, the field is clicked first, so the text can only go where it was meant to. The keyboard's
      // place is then checked: a password box is never typed into, and the result says whether the text arrived.
      const text = String(a.text ?? ""), want = String(a.target ?? "").slice(0, 160);
      const spot = frac(a.nx) !== null && frac(a.ny) !== null, strict = spot && a.strict === true && !!want;
      const focus = spot
        ? `$t=if($global:skyU -eq 'ok'){[U]::Aim(${frac(a.nx)},${frac(a.ny)},${q(want)},${own})}else{[W]::At(${frac(a.nx)},${frac(a.ny)})};${strict ? "if($t[2] -eq 'miss' -or $t[2] -eq 'else'){throw ('SKY-GONE'+[char]9+$t[3]+[char]9+$t[4])};" : ""}[W]::Glide([int]$t[0],[int]$t[1],${glide});Start-Sleep -m 20;[W]::Press(2,4,1);Start-Sleep -m 40;`
        : `[W]::Away(${own});`;
      const field = "$(if($global:skyU -eq 'ok'){[U]::Field()}else{@('unknown','','?')})";
      // Select what the box holds so the paste replaces it. Not when the keyboard is plainly somewhere that is no text box.
      const clear = a.clear === true ? "if($f[0] -ne 'other'){[W]::Tap([int[]]@(17),65,1);Start-Sleep -m 40};" : "";
      const then = a.keys ? `Start-Sleep -m 60;${pressKeys(a.keys)}Start-Sleep -m 60;` : "";
      // A short line is typed as its own characters, the way a hand types: the clipboard is left alone, so something
      // the user (or an earlier step) copied is still there to paste. Long or many-lined text is pasted, and what the
      // clipboard held before is put back afterwards. If Windows takes no typed character at all, it is pasted too.
      const paste = `try{$old=Get-Clipboard -Raw}catch{};Set-Clipboard -Value ${q(text)};Start-Sleep -m 40;[W]::Tap([int[]]@(17),86,1);$put=$true;`;
      const line = text.length <= 120 && !/[\r\n]/.test(text);
      const gap = glide <= 60 ? 1 : 15;
      const write = line ? `$n=[W]::Text(${q(text)},${gap});if($n -lt 0){${paste}}elseif($n -lt ${text.length}){throw ('SKY-CUT'+[char]9+$n)};` : paste;
      const restore = "if($put -and $old){Start-Sleep -m 350;try{Set-Clipboard -Value $old}catch{}};";
      let out;
      try {
        out = await hands(`$old=$null;$put=$false;${focus}$f=${field};if($f[0] -eq 'secret'){throw 'SKY-SECRET'};${clear}${write}Start-Sleep -m 40;$g=${field};${then}$r=(@($g)+[W]::Title()) -join [char]9;${restore}$r`);
      } catch (e) {
        const cut = /SKY-CUT\s*(\d+)/.exec(e.message);
        if (cut) throw new Error(`Typing stopped after ${cut[1]} of ${text.length} characters: another window came to the front or a key was being held. Look at the box before going on; to start over, type again with clear true.`);
        if (/SKY-SECRET/.test(e.message)) throw new Error("The keyboard is in a password box, so nothing was typed. Passwords and codes are typed by the user: ask them to type it, then carry on.");
        if (/SKY-GONE/.test(e.message)) { const [, label = "", more = ""] = e.message.split("\t"); throw new Error(`"${want}" is not at that place any more, so nothing was typed${label && !label.startsWith('""') ? ` (${label} is there now)` : ""}.${more ? ` Controls nearby: ${more}.` : ""} Use the newest controls list.`); }
        throw e;
      }
      return front(typed(text, a.keys, out), String(out).split("\t")[3]);
    }
    case "key": return front(`pressed ${a.keys}`, await hands(`[W]::Away(${own});${pressKeys(String(a.keys ?? ""))}Start-Sleep -m 60;[W]::Title()`));
    case "move": await ps(here); return "moved";
    case "stroke": {
      if (a.direct !== true || !Array.isArray(a.points) || a.points.length < 4 || a.points.length > 320 || a.points.length % 2 || a.points.some((v) => frac(v) === null)) throw new Error("Invalid drawing path; nothing was pressed.");
      const pts = a.points;
      const moves = [];
      for (let i = 2; i < pts.length; i += 2) moves.push(`[W]::GlideTo(${pts[i]},${pts[i + 1]},20);`);
      // One native call, not a network call per point. Always release the button, including failure.
      await hands(`[W]::Away(${own});[W]::GlideTo(${pts[0]},${pts[1]},${glide});$dn=$false;try{[W]::Hold(2);$dn=$true;${moves.join("")}}finally{if($dn){[W]::Hold(4)}}`);
      return "stroke executed; inspect the canvas and save it before claiming the drawing is finished";
    }
    case "drag": {
      const X2 = Math.round((a.x2 ?? 0) * scale), Y2 = Math.round((a.y2 ?? 0) * scale);
      // Dragging is a held press that travels: both ends are reached by moving, never by jumping.
      const to = frac(a.nx2) !== null && frac(a.ny2) !== null ? `[W]::GlideTo(${frac(a.nx2)},${frac(a.ny2)},${Math.max(glide, 220)})` : at(a.nx2, a.ny2, X2, Y2);
      const from = frac(a.nx) !== null && frac(a.ny) !== null ? `[W]::GlideTo(${frac(a.nx)},${frac(a.ny)},${glide})` : here;
      // The button never stays down: if anything goes wrong on the way, it is let go.
      await hands(`$dn=$false;try{${from};Start-Sleep -m 20;[W]::Hold(2);$dn=$true;Start-Sleep -m 30;${to};Start-Sleep -m 30;[W]::Hold(4);$dn=$false}finally{if($dn){[W]::Hold(4)}}`);
      return "dragged";
    }
    case "scroll": {
      // The wheel turns whatever is under the pointer. With no place given that is the middle of the window in
      // front, not the middle of the screen, which may be another app or nothing that scrolls.
      const n = Math.max(-20, Math.min(20, Math.round(a.amount ?? 3))) || 3;
      const spot = frac(a.nx) !== null && frac(a.ny) !== null ? `[W]::GlideTo(${frac(a.nx)},${frac(a.ny)},${Math.max(glide, 120)})`
        : a.x || a.y ? `[void][W]::SetCursorPos(${X},${Y})` : `$m=[W]::Mid([W]::Front(${own}));[W]::Glide($m[0],$m[1],120)`;
      // A long way is turned a few notches at a time, the way a hand turns a wheel: apps that scroll smoothly drop one huge turn.
      const turns = []; for (let left = Math.abs(n); left > 0; left -= 3) turns.push(`[W]::Wheel(${Math.sign(n) * Math.min(3, left)})`);
      await hands(`${spot};Start-Sleep -m 40;${turns.join(";Start-Sleep -m 35;")}`);
      return `scrolled ${n > 0 ? "down" : "up"} ${Math.abs(n)} notch${Math.abs(n) === 1 ? "" : "es"}`;
    }
    case "open_url": {
      // A web address, or a link that opens an app at the right place (a chat, a new email, a settings page).
      if (!LINK.test(String(a.url))) throw new Error("Only web addresses and app links can be opened");
      if (/^https?:/i.test(a.url)) { const title = await ps(`$b=[W]::Wins();$g=[W]::Fg();Start-Process ${q(a.url)};[void][W]::Fresh($b,$g,${own},10);[W]::Title()`); return front(`opened ${a.url}`, title); }
      const scheme = String(a.url).split(":")[0].toLowerCase();
      const title = await ps(`$b=[W]::Wins();$g=[W]::Fg();try{Start-Process ${q(a.url)}}catch{throw 'No app on this computer opens ${scheme} links. Open the app by name instead.'};[void][W]::Fresh($b,$g,${own},12);[W]::Title()`);
      return front(`opened the ${scheme} link`, title);
    }
    case "open_app": {
      const app = String(a.app ?? "").trim(), name = app.toLowerCase();
      if (!app) throw new Error("No app name");
      // A folder by its everyday name, then a program by name or path, then the closest app in the Start menu (Store apps included).
      const start = name === "downloads" ? "Start-Process explorer.exe 'shell:Downloads'"
        : FOLDERS[name] ? `Start-Process explorer.exe ('"'+[Environment]::GetFolderPath(${q(FOLDERS[name])})+'"')`
        : EXPLORER.test(name) ? "Start-Process explorer.exe"
        : `$n=${q(app)};try{Start-Process -FilePath $n}catch{$e=[System.Management.Automation.WildcardPattern]::Escape($n);$all=Get-StartApps;$m=$all|Where-Object{$_.Name -eq $n}|Select-Object -First 1;if(-not $m){$m=$all|Where-Object{$_.Name -like ($e+'*')}|Sort-Object {$_.Name.Length}|Select-Object -First 1};if(-not $m){$m=$all|Where-Object{$_.Name -like ('*'+$e+'*')}|Sort-Object {$_.Name.Length}|Select-Object -First 1};if($m){Start-Process ('shell:AppsFolder\\'+$m.AppID)}else{throw ('No app called '+$n+' was found on this computer.')}}`;
      // An app that is already open opens no new window: it comes to the front instead. If nothing at all was
      // seen, a window with the app's name in its title is brought forward.
      const named = /^[\p{L}\p{N} ._+&'()-]{2,60}$/u.test(app) && !FOLDERS[name] && !EXPLORER.test(name) && name !== "downloads";
      const [shown, title = ""] = (await ps(`$b=[W]::Wins();$g=[W]::Fg();${start};$f=[W]::Fresh($b,$g,${own},14);${named ? `if($f -eq 0){$h=[W]::Find(${q(app.replace(/\.exe$/i, ""))},${own});if($h -ne 0 -and [W]::Focus([IntPtr]$h)){$f=1}};` : ""}[string]$f+[char]9+[W]::Title()`)).split("\t");
      return shown === "2" ? `opened ${app}; its window is in front: "${title.slice(0, 120)}"`
        : shown === "1" ? `${app} was already open; its window is in front: "${title.slice(0, 120)}"`
        : `started ${app}; no window of it was seen yet (in front: "${title.slice(0, 80)}"). Look before going on`;
    }
    case "list_files": { const d = inside(a.path); const items = await fs.readdir(d, { withFileTypes: true }); return items.slice(0, 300).map((i) => (i.isDirectory() ? "[dir] " : "") + i.name).join("\n"); }
    case "make_folder": await fs.mkdir(inside(a.path), { recursive: true }); return `created ${a.path}`;
    case "move_file": case "rename_file": { const to = inside(a.to); await fs.mkdir(path.dirname(to), { recursive: true }); await fs.rename(inside(a.path), to); return `moved → ${to}`; }
    case "read_text": return (await fs.readFile(inside(a.path), "utf8")).slice(0, 20000);
    case "write_text": await fs.writeFile(inside(a.path), String(a.text ?? "")); return `wrote ${a.path}`;
    // The controls on the screen right now, by name and position. Nothing is touched.
    case "look": return ps(`$h=[W]::Front(${own});if($global:skyU -eq 'ok' -and $h -ne 0){[U]::Look($h,[W]::Pops($h,${own}),240)}else{''}`, 8000);
    // The words in the window in front, read from Windows. Nothing is touched.
    case "read": return ps(`$h=[W]::Front(${own});if($global:skyU -eq 'ok' -and $h -ne 0){[U]::Read($h,3000)}else{''}`, 12000);
    // For the app itself after each step: which window is in front, whether it is a dialog box, and its controls.
    case "scan": {
      const out = await ps(`$h=[W]::Front(${own});[W]::Info($h)+[char]9+$(if($global:skyU -eq 'ok' -and $h -ne 0){[U]::Look($h,[W]::Pops($h,${own}),240)}else{''})`, 8000);
      const [title = "", kind = "", controls = ""] = String(out).split("\t");
      return { result: controls, front: title, dialog: kind === "dialog" };
    }
    case "wait": await new Promise((r) => setTimeout(r, Math.min(5000, a.ms ?? 1000))); return "waited";
    case "files": return files(a);
    case "run": return run(a);
    case "clip": {
      if (a.op === "write") { const text = String(a.text ?? ""); await ps(`Set-Clipboard -Value ${q(text)}`); return `copied ${text.length} characters to the clipboard`; }
      const got = await ps("$c=Get-Clipboard -Raw;if($null -eq $c){''}else{[string]$c}");
      return got ? got.slice(0, 60000) : "The clipboard holds no text right now.";
    }
    case "window": {
      if (a.op === "list") return (await ps(`[W]::List(${own})`)) || "No app windows are open.";
      if (a.op === "desktop") { await ps("(New-Object -ComObject Shell.Application).MinimizeAll();Start-Sleep -m 250"); return "every window was minimized; the desktop is showing"; }
      const want = String(a.app ?? "").slice(0, 120);
      const none = `No open window has "${want}" in its title. Open windows: `;
      const out = await ps(`$h=[W]::Find(${q(want)},${own});if($h -eq 0){throw (${q(none)}+([W]::List(${own})).Replace([string][char]10,'; '))};$n=[W]::Place($h,${q(a.op)});Start-Sleep -m 220;$n+[char]9+[W]::Title()`);
      const [name = "", title = ""] = String(out).split("\t");
      const did = { focus: "brought to the front", left: "put on the left half of the screen", right: "put on the right half of the screen", maximize: "maximized", minimize: "minimized", restore: "restored", close: "asked to close" }[a.op] ?? a.op;
      return front(`"${name.slice(0, 120)}" was ${did}`, a.op === "minimize" || a.op === "close" ? title : "");
    }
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
    if (req.url === "/action") { const done = await act({ ...body, own: [] }); const r = typeof done === "string" ? done : done.result; log(`${body.type} ${JSON.stringify({ ...body, text: body.text ? `[${String(body.text).length} chars]` : undefined })} → ok`); return send(200, { ok: true, result: r }); }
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
        // `names` says whether clicks can be aimed by a control's name on this laptop.
        let names = "";
        const shell = await ps("[string]$global:skyU", 40000).then((v) => { names = v; return ""; }, (e) => e.message || "PowerShell did not start");
        return reply({ ok: true, platform: process.platform, paused: cfg.paused, shell, names });
      }
      if (m.op === "act") {
        const a = m.action && typeof m.action === "object" ? m.action : {};
        const done = await act({ ...a, own: m.own, direct: true });
        const result = typeof done === "string" ? done : done.result;
        if (a.type !== "look" && a.type !== "scan" && a.type !== "read") log(`sky ${a.type} ${JSON.stringify({ ...a, text: a.text ? `[${String(a.text).length} chars]` : undefined })} → ${String(result).slice(0, 160)}`);
        const more = typeof done === "object" ? { ...(done.at ? { at: done.at } : {}), ...(typeof done.front === "string" ? { front: done.front, dialog: done.dialog === true } : {}) } : {};
        return reply({ ok: true, result, ...more });
      }
      reply({ ok: false, error: "Unknown request" });
    } catch (e) {
      log(`ERROR ${e.message}`);
      reply({ ok: false, error: String(e.message).slice(0, 300) });
    }
  });
  // The app is gone: this helper must not stay behind holding the port.
  process.on("disconnect", () => { for (const j of jobs.values()) stopJob(j); try { shell?.kill(); } catch { /* already gone */ } process.exit(0); });
}
