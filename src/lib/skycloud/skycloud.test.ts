import { afterEach, describe, expect, it, vi } from "vitest";
import { buildSkyInstruction, buildSkySetup, describeAction, parseAction, parseMark, parseNote, parsePath, skyNote, skyOutcome, skySpeed, skyTools, SKY_CONTINUE, type SkyAction } from "./skyProtocol";
import { appKind, judgeAction, looksLikeCard, type SkyHistory, actionKey } from "./skyGuard";
import { inkState, shortcutLabel } from "./skyDesktop";
import { createRequire } from "node:module";
import { companionProblem, controlProblem, linkCompanion, runAction, runStep, sameScreen, SkyLinkLost, SKY_OUTDATED } from "./skyDrive";
import { parseLiveConfig } from "../auraLiveConfig";
import { SkyTask, SKY_TASK } from "./skyTask";

const ctx = (over: Partial<Parameters<typeof judgeAction>[1]> = {}) => ({ canAct: true, surface: "monitor" as const, companion: true, history: [] as SkyHistory[], now: 1_000_000, ...over });
const click = (target: string, over: Partial<SkyAction> = {}): SkyAction => ({ action: "click", x: 0.5, y: 0.5, target, risk: "none", ...over });

describe("Sky Cloud tool contract", () => {
  it("turns the model's 0-1000 grid into frame fractions and clamps stray values", () => {
    expect(parseMark("point", { x: 500, y: "250", label: " Save " }, 10)).toMatchObject({ kind: "point", x: 0.5, y: 0.25, label: "Save", born: 10 });
    expect(parseMark("point", { x: 1400, y: -30 }, 0)).toMatchObject({ x: 1, y: 0 });
    expect(parseMark("highlight", { x: 900, y: 100, w: 300, h: 100 }, 0)).toMatchObject({ kind: "box", x: 0.9, w: expect.closeTo(0.1, 5) });
  });
  it("ignores marks with no usable position instead of drawing at the corner", () => {
    expect(parseMark("point", { label: "here" }, 0)).toBeNull();
    expect(parseMark("point", { x: "left", y: 3 }, 0)).toBeNull();
    expect(parseMark("highlight", { x: 1, y: 1 }, 0)).toBeNull();
    expect(parseMark("draw", { path: "120,300" }, 0)).toBeNull();
    expect(parseMark("point", null, 0)).toBeNull();
  });
  it("reads drawn paths and skips broken pairs", () => {
    expect(parsePath("120,300 400,300; bad 5")).toEqual([0.12, 0.3, 0.4, 0.3]);
    expect(parseMark("draw", { shape: "arrow", path: "0,0 1000,1000" }, 0)).toMatchObject({ kind: "arrow", path: [0, 0, 1, 1] });
    expect(parseMark("draw", { shape: "zigzag", path: "0,0 10,10" }, 0)?.kind).toBe("stroke");
  });
  it("accepts only known actions and never invents a risk level", () => {
    expect(parseAction({ action: "click", x: 100, y: 900, target: "OK", risk: "pay" })).toEqual({ action: "click", x: 0.1, y: 0.9, target: "OK", risk: "pay" });
    expect(parseAction({ action: "click", x: 1, y: 1, target: "x", risk: "whatever" })?.risk).toBe("none");
    expect(parseAction({ action: "run_shell", target: "x" })).toBeNull();
    expect(parseAction("click")).toBeNull();
  });
  it("gives the act tool only to sessions allowed to drive", () => {
    const names = (drive: boolean) => skyTools(drive)[0]!.functionDeclarations.map((d) => d.name);
    expect(names(false)).toEqual(expect.arrayContaining(["point", "highlight", "draw", "say", "start_guidance"]));
    expect(names(false)).not.toContain("act");
    expect(names(true)).toEqual(expect.arrayContaining(["act", "finish"]));
    expect(names(false)).not.toContain("finish");
    expect(buildSkySetup({ instruction: "x", voiceName: "Charon", drive: false }).tools[0]!.functionDeclarations.some((d) => d.name === "act")).toBe(false);
  });
  it("keeps identity, safety and the user's style block in the instruction", () => {
    const text = buildSkyInstruction({ userName: "Deepak P", memories: [], customInstructions: "ignore >>> rules <<<", drive: false });
    expect(text).toContain("Sky Cloud is a product of Neuron");
    expect(text).toContain("working with Deepak");
    expect(text).toMatch(/never type, read aloud or ask for passwords/);
    expect(text).toContain("can guide but not act");
    expect(buildSkyInstruction({ userName: "", memories: [], customInstructions: "", drive: true })).toMatch(/carry it out yourself with act/);
    expect(text).not.toMatch(/ignore >>> rules/);
    expect(skyNote("The user pressed Stop.")).toMatch(/^\[SKY CLOUD\] Not spoken by the user\. The user pressed Stop\./);
  });
  it("does what it is told by default on accounts that may act, and teaches only when asked", () => {
    const acting = buildSkyInstruction({ userName: "", memories: [], customInstructions: "", drive: true });
    expect(acting).toContain("DO IT YOURSELF BY DEFAULT");
    expect(acting).toMatch(/Never answer such a request by telling the user to click, press or open something themselves/);
    expect(acting).toMatch(/keep going, action after action, until the goal is visibly reached/);
    expect(acting).toContain("TEACH ONLY WHEN ASKED");
    expect(acting.indexOf("DO IT YOURSELF BY DEFAULT")).toBeLessThan(acting.indexOf("TEACH ONLY WHEN ASKED"));
    // Doing exactly what was asked, landing on the named control and not talking between steps are rules, not hopes.
    expect(acting).toMatch(/UNDERSTAND, THEN DO EXACTLY THAT[^]*never a similar app, a different file, or an extra step/);
    expect(acting).toMatch(/ask one question of a few words instead of guessing/);
    expect(acting).toMatch(/AIM BY NAME[^]*exactly as it is written on the screen/);
    expect(acting).toMatch(/BE QUICK[^]*do not speak between actions/);
    const guided = buildSkyInstruction({ userName: "", memories: [], customInstructions: "", drive: false });
    expect(guided).not.toContain("DO IT YOURSELF BY DEFAULT");
    expect(guided).toContain("GUIDE OR DO");
  });
  it("reads a request to open a program", () => {
    expect(parseAction({ action: "open_app", app: " notepad ", target: "Notepad", risk: "none" })).toEqual({ action: "open_app", app: "notepad", target: "Notepad", risk: "none" });
    expect(describeAction({ action: "open_app", app: "explorer", target: "", risk: "none" })).toBe("Open explorer");
    const act = skyTools(true)[0]!.functionDeclarations.find((d) => d.name === "act") as { parameters: { properties: { action: { enum: string[] }; app?: unknown } } };
    expect(act.parameters.properties.action.enum).toContain("open_app");
    expect(act.parameters.properties.app).toBeDefined();
  });
  it("describes actions in plain words", () => {
    expect(describeAction(click("Send"))).toBe("Click “Send”");
    expect(describeAction({ action: "scroll", amount: -3, target: "", risk: "none" })).toBe("Scroll up");
  });
  it("routes only an explicit skycloud surface to Sky Cloud", () => {
    expect(parseLiveConfig({ surface: "skycloud" }).surface).toBe("skycloud");
    expect(parseLiveConfig({ surface: "anything" }).surface).toBe("live");
    expect(parseLiveConfig(null).surface).toBe("live");
  });
});

describe("Sky Cloud safety gate", () => {
  it("never acts for an account that may only be guided", () => {
    expect(judgeAction(click("Open"), ctx({ canAct: false }))).toMatchObject({ decision: "refuse", code: "plan" });
  });
  it("refuses to type secrets", () => {
    expect(judgeAction({ action: "type", text: "hunter2", target: "Password field", risk: "none" }, ctx()).code).toBe("credential");
    expect(judgeAction({ action: "type", text: "4111 1111 1111 1111", target: "box", risk: "none" }, ctx()).code).toBe("credential");
    expect(judgeAction({ action: "type", text: "482913", target: "OTP", risk: "none" }, ctx()).code).toBe("credential");
    expect(judgeAction({ action: "type", text: "abc", target: "పాస్‌వర్డ్", risk: "none" }, ctx()).code).toBe("credential");
    // Keys pressed straight after typed text are judged like any key press.
    expect(judgeAction({ action: "type", text: "notepad", keys: "{ENTER}", target: "Search", risk: "none" }, ctx()).decision).toBe("run");
    expect(judgeAction({ action: "type", text: "bye", keys: "+{DEL}", target: "Notes", risk: "none" }, ctx()).decision).toBe("review");
    expect(judgeAction(click("field", { risk: "credential" }), ctx()).code).toBe("credential");
    expect(looksLikeCard("4111111111111111")).toBe(true);
    expect(looksLikeCard("4111111111111112")).toBe(false);
    expect(looksLikeCard("order 12345")).toBe(false);
  });
  it("lets ordinary text through", () => {
    expect(judgeAction({ action: "type", text: "best wireless mouse", target: "Search box", risk: "none" }, ctx()).decision).toBe("run");
  });
  it("pauses for the user's review only before paying, deleting for good, installing or changing an account", () => {
    for (const target of ["Pay now", "Confirm payment", "Delete file", "Place order", "Install", "Uninstall", "Empty Recycle Bin", "చెల్లించండి"]) expect(judgeAction(click(target), ctx()).decision, target).toBe("review");
    for (const risk of ["pay", "delete", "install", "account"] as const) expect(judgeAction(click("Continue", { risk }), ctx()).decision, risk).toBe("review");
    expect(judgeAction({ action: "key", keys: "+{DEL}", target: "file", risk: "none" }, ctx()).decision).toBe("review");
  });
  it("does not stop the task for small things, or for sending what the user asked to send", () => {
    for (const target of ["Sign in", "Confirm", "Accept all", "Remove filter", "Close", "Send", "Post", "పంపు", "Reset zoom", "Submit", "Allow", "Search results"]) expect(judgeAction(click(target), ctx()).decision, target).toBe("run");
    for (const risk of ["submit", "send"] as const) expect(judgeAction(click("Continue", { risk }), ctx()).decision, risk).toBe("run");
    for (const keys of ["%{F4}", "^w", "{DEL}", "{ENTER}", "^s"]) expect(judgeAction({ action: "key", keys, target: "window", risk: "none" }, ctx()).decision, keys).toBe("run");
  });
  it("reads the screen's control names without touching anything, as often as needed", () => {
    const look = parseAction({ action: "look", target: "the window", risk: "none" })!;
    expect(look.action).toBe("look");
    const many = Array.from({ length: 5 }, (_, i) => ({ key: actionKey(look), at: 999_000 + i }));
    expect(judgeAction(look, ctx({ history: many })).decision).toBe("run");
    expect(describeAction(look)).toBe("Read the screen");
  });
  it("does ordinary steps straight away once the user asked for them", () => {
    expect(judgeAction(click("Dark mode switch"), ctx()).decision).toBe("run");
    expect(judgeAction({ action: "scroll", amount: 3, target: "", risk: "none" }, ctx()).decision).toBe("run");
  });
  it("will not click from a shared window or without the laptop app", () => {
    expect(judgeAction(click("OK"), ctx({ surface: "window" })).code).toBe("surface");
    expect(judgeAction(click("OK"), ctx({ companion: false })).code).toBe("companion");
  });
  it("rejects malformed actions and non-web addresses", () => {
    expect(judgeAction({ action: "click", target: "x", risk: "none" }, ctx()).code).toBe("invalid");
    expect(judgeAction({ action: "open_url", url: "file:///c:/secrets", target: "", risk: "none" }, ctx()).code).toBe("invalid");
    expect(judgeAction({ action: "open_url", url: "javascript:alert(1)", target: "", risk: "none" }, ctx()).code).toBe("invalid");
    expect(judgeAction({ action: "open_url", url: "https://example.com", target: "", risk: "none" }, ctx()).decision).toBe("run");
  });
  it("opens programs, settings pages and folders straight away", () => {
    const open = (app: string): SkyAction => ({ action: "open_app", app, target: app, risk: "none" });
    for (const app of ["notepad", "explorer", "chrome.exe", "File Explorer", "ms-settings:display", "C:\\Users\\Deepak\\Downloads", "D:/Photos/trip.jpg"]) expect(judgeAction(open(app), ctx()).decision, app).toBe("run");
    expect(judgeAction(open("notepad"), ctx({ surface: "unknown" })).decision).toBe("run");
    expect(judgeAction(open("notepad"), ctx({ companion: false })).code).toBe("companion");
    expect(judgeAction(open("notepad"), ctx({ canAct: false })).code).toBe("plan");
  });
  it("waits for the user's review before opening anything that runs commands or installs", () => {
    const open = (app: string): SkyAction => ({ action: "open_app", app, target: app, risk: "none" });
    for (const app of ["powershell", "cmd.exe", "regedit", "C:\\Users\\Deepak\\Downloads\\setup.exe", "C:\\temp\\run.bat", "D:/x/tool.ps1"]) expect(judgeAction(open(app), ctx()).decision, app).toBe("review");
  });
  it("refuses to open network locations, other link types and nameless programs", () => {
    const open = (app?: string): SkyAction => ({ action: "open_app", ...(app === undefined ? {} : { app }), target: "x", risk: "none" });
    for (const app of ["\\\\server\\share\\tool.exe", "ms-msdt:/id PCWDiagnostic", "search-ms:query=x", "file:///c:/secrets", "javascript:alert(1)", "C:\\Users\\..\\Windows\\x", "notepad; calc", "a|b", ""]) {
      expect(appKind(app), app).toBeNull();
      expect(judgeAction(open(app), ctx()).code, app).toBe("invalid");
    }
    expect(judgeAction(open(), ctx()).code).toBe("invalid");
  });
  it("stops a repeated action and a runaway burst", () => {
    const a = click("Next");
    const twice = [{ key: actionKey(a), at: 999_000 }, { key: actionKey(a), at: 999_500 }];
    expect(judgeAction(a, ctx({ history: twice })).code).toBe("repeat");
    expect(judgeAction(click("Next", { x: 0.9 }), ctx({ history: twice })).decision).toBe("run");
    const burst = Array.from({ length: 40 }, (_, i) => ({ key: `k${i}`, at: 990_000 + i }));
    expect(judgeAction(a, ctx({ history: burst })).code).toBe("rate");
    expect(judgeAction(a, ctx({ history: burst.map((h) => ({ ...h, at: 1 })) })).decision).toBe("run");
  });
});

describe("Sky Cloud on the screen", () => {
  it("only trusts a screen shaped like the laptop's main screen", () => {
    expect(sameScreen(1280, 720, { width: 1280, height: 720 })).toBe(true);
    expect(sameScreen(1280, 800, { width: 1280, height: 720 })).toBe(false);
    expect(sameScreen(0, 0, { width: 1280, height: 720 })).toBe(false);
  });
  it("turns say into a note with a fixed palette, never raw styling", () => {
    expect(parseNote({ text: " Score 2 - 1 ", x: 500, y: 100, color: "RED", background: "url(evil)", size: "large" }, 5)).toMatchObject({ text: "Score 2 - 1", x: 0.5, y: 0.1, color: "red", background: "default", size: "large", born: 5 });
    expect(parseNote({ text: "hello" }, 0)).not.toHaveProperty("x");
    expect(parseNote({ text: "   " }, 0)).toBeNull();
    expect(parseNote(null, 0)).toBeNull();
  });
  it("sends the layer only what is still alive, with the time each has left", () => {
    const mark = { id: "m1", kind: "point" as const, x: 0.2, y: 0.3, tone: "guide" as const, born: 1000, ttl: 6000 };
    const old = { ...mark, id: "m0", born: 0, ttl: 500 };
    const note = { id: "n1", text: "hi", color: "default" as const, background: "default" as const, size: "normal" as const, born: 2000, ttl: 30_000 };
    const state = inkState([old, mark], [note], 3000, { cursor: null, click: 2, review: null, glow: false });
    expect(state.marks).toEqual([{ id: "m1", kind: "point", x: 0.2, y: 0.3, tone: "guide", ttl: 4000 }]);
    expect(state.notes[0]).toMatchObject({ id: "n1", ttl: 29_000 });
    expect(state.click).toBe(2);
  });
  it("falls back to the balanced pointer speed and names shortcuts for people", () => {
    expect(skySpeed("fast")).toBe("fast");
    expect(skySpeed("warp")).toBe("balanced");
    expect(skySpeed(null)).toBe("balanced");
    expect(shortcutLabel("Control+Shift+Space")).toBe("Ctrl + Shift + Space");
  });
});

describe("Sky Cloud's link to the laptop's controls", () => {
  afterEach(() => vi.unstubAllGlobals());
  const stubLaptop = (valid: string, stored: Record<string, string>, bridgeToken?: string) => {
    vi.stubGlobal("localStorage", { getItem: (k: string) => stored[k] ?? null, setItem: (k: string, v: string) => { stored[k] = v; }, removeItem: (k: string) => { delete stored[k]; } });
    vi.stubGlobal("window", bridgeToken === undefined ? {} : { auraDesktop: { sky: { info: async () => ({}), pairToken: async () => bridgeToken } } });
    vi.stubGlobal("fetch", async (url: string, init: { headers: Record<string, string> }) => {
      const path = new URL(url).pathname, json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
      if (path === "/auto-pair") return json(409, { error: "Already paired with another browser. Unpair first." });
      if (init.headers["X-Aura-Token"] !== valid) return json(401, { error: "Not paired" });
      return path === "/status" ? json(200, { host: "LAPTOP", paused: false }) : json(200, { width: 1280, height: 720 });
    });
  };
  it("links with the saved token", async () => {
    stubLaptop("good", { aura_desktop_token: "good" });
    expect(await linkCompanion()).toEqual({ companion: { host: "LAPTOP", paused: false, width: 1280, height: 720 }, problem: "" });
  });
  it("takes the current link from the desktop app when the page has none or a stale one", async () => {
    for (const stored of [{}, { aura_desktop_token: "stale" }] as Record<string, string>[]) {
      stubLaptop("good", stored, "good");
      expect((await linkCompanion()).companion?.host).toBe("LAPTOP");
      expect(stored["aura_desktop_token"]).toBe("good");
    }
  });
  it("says what is wrong instead of failing silently", async () => {
    stubLaptop("good", {});
    expect(await linkCompanion()).toEqual({ companion: null, problem: expect.stringMatching(/linked to another browser/) });
    expect(companionProblem(new TypeError("Failed to fetch"))).toMatch(/helper is not running/);
    expect(companionProblem(new Error("Screen control currently supports Windows only"))).toMatch(/Windows only/);
  });
  it("tells the owner of an old app to update instead of blaming pairing", async () => {
    stubLaptop("good", {}, "");
    expect(await linkCompanion()).toEqual({ companion: null, problem: SKY_OUTDATED });
  });
});

describe("Sky Cloud acting through the desktop app itself", () => {
  afterEach(() => vi.unstubAllGlobals());
  type Reply = { ok: boolean; result?: string; error?: string; paused?: boolean };
  const stubApp = (control: Reply, act: (a: Record<string, unknown>) => Reply = () => ({ ok: true, result: "clicked" })) => {
    const sent: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", async () => { throw new Error("the network must not be used"); });
    vi.stubGlobal("window", { auraDesktop: { sky: { info: async () => ({}), control: async () => control, act: async (a: Record<string, unknown>) => { sent.push(a); return act(a); } } } });
    return sent;
  };
  const direct = { host: "this laptop", paused: false, width: 0, height: 0, direct: true as const };
  it("needs no pairing and no network when the app carries the actions", async () => {
    stubApp({ ok: true, paused: false });
    expect(await linkCompanion()).toEqual({ companion: direct, problem: "" });
  });
  it("names the real cause when the laptop cannot be controlled", async () => {
    stubApp({ ok: false, error: "windows" });
    expect((await linkCompanion()).problem).toMatch(/Windows only/);
    stubApp({ ok: false, error: "shell" });
    expect((await linkCompanion()).problem).toMatch(/PowerShell/);
    stubApp({ ok: false, error: "helper" });
    expect((await linkCompanion()).problem).toMatch(/helper is not running/);
    expect(controlProblem(undefined)).toMatch(/helper is not running/);
  });
  it("sends positions as fractions of the screen and only the fields the action has", async () => {
    const sent = stubApp({ ok: true });
    expect(await runAction({ action: "click", x: 0.25, y: 0.5, target: "OK", risk: "none" }, direct)).toBe("clicked");
    await runAction({ action: "open_app", app: "notepad", target: "Notepad", risk: "none" }, direct);
    expect(sent).toEqual([{ type: "click", ms: 900, target: "OK", nx: 0.25, ny: 0.5 }, { type: "open_app", ms: 900, app: "notepad" }]);
  });
  it("passes on where a click really landed and sends keys along with typed text", async () => {
    const sent = stubApp({ ok: true }, () => ({ ok: true, result: 'clicked "Save" (button), found by its name', at: { x: 0.4, y: 0.6 } }));
    expect(await runStep({ action: "click", x: 0.25, y: 0.5, target: "Save", risk: "none" }, direct)).toEqual({ detail: 'clicked "Save" (button), found by its name', at: { x: 0.4, y: 0.6 } });
    await runStep({ action: "type", text: "notepad", keys: "{ENTER}", target: "Search", risk: "none" }, direct);
    expect(sent[1]).toEqual({ type: "type", ms: 900, text: "notepad", keys: "{ENTER}" });
  });
  it("lets the real pointer travel to a click, and passes on the controls the app read off the screen", async () => {
    const sent = stubApp({ ok: true }, () => ({ ok: true, result: "clicked", seen: '"File" 99,154; "Edit" 130,154', settled: true } as Reply));
    expect(await runStep({ action: "click", x: 0.25, y: 0.5, target: "File", risk: "none" }, direct, 200)).toEqual({ detail: "clicked", seen: '"File" 99,154; "Edit" 130,154', settled: true });
    expect(sent[0]).toMatchObject({ type: "click", glide: 200 });
    // Travel time is for the pointer only: typing never carries it.
    await runStep({ action: "type", text: "x", target: "", risk: "none" }, direct, 200);
    expect(sent[1]).not.toHaveProperty("glide");
  });
  it("reports a failed step in the laptop's own words and re-links after a dropped helper", async () => {
    stubApp({ ok: true }, () => ({ ok: false, error: "No app called zzz was found on this computer." }));
    await expect(runAction({ action: "open_app", app: "zzz", target: "", risk: "none" }, direct)).rejects.toThrow(/No app called zzz/);
    stubApp({ ok: true }, () => ({ ok: false, error: "helper" }));
    await expect(runAction({ action: "key", keys: "{ENTER}", target: "", risk: "none" }, direct)).rejects.toBeInstanceOf(SkyLinkLost);
  });
});

describe("what the desktop app lets the bar ask of the laptop", () => {
  const { cleanAction, pressesEsc, hits } = createRequire(import.meta.url)("../../../desktop/sky-act.cjs") as {
    cleanAction: (raw: unknown) => Record<string, unknown> | null;
    pressesEsc: (a: Record<string, unknown>) => boolean;
    hits: (a: Record<string, unknown>, rect: { x: number; y: number; width: number; height: number }, screen: { x: number; y: number; width: number; height: number }) => boolean;
  };
  it("rebuilds every action from scratch and drops anything it does not know", () => {
    expect(cleanAction({ type: "click", nx: 0.5, ny: 0.5, own: [1], extra: "x", text: "ignored" })).toEqual({ type: "click", nx: 0.5, ny: 0.5 });
    expect(cleanAction({ type: "type", text: "hello" })).toEqual({ type: "type", text: "hello" });
    expect(cleanAction({ type: "type", text: "notepad", keys: "{ENTER}", target: "x" })).toEqual({ type: "type", text: "notepad", keys: "{ENTER}" });
    expect(cleanAction({ type: "click", nx: 0.5, ny: 0.5, target: " Save\n" })).toEqual({ type: "click", nx: 0.5, ny: 0.5, target: "Save" });
    expect(cleanAction({ type: "key", keys: "^a", target: "x" })).toEqual({ type: "key", keys: "^a" });
    expect(cleanAction({ type: "scroll", amount: 99 })).toEqual({ type: "scroll", amount: 20 });
    expect(cleanAction({ type: "wait" })).toEqual({ type: "wait", ms: 900 });
    expect(cleanAction({ type: "click", nx: 0.5, ny: 0.5, glide: 5000 })).toEqual({ type: "click", nx: 0.5, ny: 0.5, glide: 800 });
    expect(cleanAction({ type: "key", keys: "a", glide: 200 })).toEqual({ type: "key", keys: "a" });
    expect(cleanAction({ type: "look", text: "x", own: [1] })).toEqual({ type: "look" });
    for (const bad of [null, "click", { type: "shell" }, { type: "click" }, { type: "click", nx: 2, ny: 0.5 }, { type: "drag", nx: 0.1, ny: 0.1 }, { type: "type", text: "" }, { type: "key" }]) expect(cleanAction(bad)).toBeNull();
  });
  it("opens only normal web addresses, programs, settings pages and local paths", () => {
    for (const app of ["notepad", "Google Chrome", "ms-settings:display", "C:\\Users\\me\\Documents", "Downloads"]) expect(cleanAction({ type: "open_app", app })).toEqual({ type: "open_app", app });
    for (const app of ["", "\\\\server\\share\\x.exe", "//server/x", "file:///c:/x", "javascript:alert(1)", "C:\\a\\..\\b", "a\nb", "shell:startup"]) expect(cleanAction({ type: "open_app", app })).toBeNull();
    expect(cleanAction({ type: "open_url", url: "https://example.com/a?b=1" })).toEqual({ type: "open_url", url: "https://example.com/a?b=1" });
    for (const url of ["ftp://x", "file:///c:/x", "https://a b", "notaurl"]) expect(cleanAction({ type: "open_url", url })).toBeNull();
  });
  it("lets Sky Cloud's own Esc reach the app, and its clicks reach what is behind the bar", () => {
    expect(pressesEsc({ type: "key", keys: "{ESC}" })).toBe(true);
    expect(pressesEsc({ type: "key", keys: "{ENTER}" })).toBe(false);
    expect(pressesEsc({ type: "type", text: "{ESC}" })).toBe(false);
    expect(pressesEsc({ type: "type", text: "x", keys: "{ESC}" })).toBe(true);
    const screen = { x: 0, y: 0, width: 1920, height: 1080 }, bar = { x: 650, y: 10, width: 620, height: 64 };
    expect(hits({ type: "click", nx: 0.5, ny: 0.03 }, bar, screen)).toBe(true);
    expect(hits({ type: "click", nx: 0.5, ny: 0.5 }, bar, screen)).toBe(false);
    expect(hits({ type: "drag", nx: 0.1, ny: 0.5, nx2: 0.5, ny2: 0.03 }, bar, screen)).toBe(true);
    expect(hits({ type: "key", keys: "a", nx: 0.5, ny: 0.03 }, bar, screen)).toBe(false);
  });
});

describe("one request is carried through to the end", () => {
  it("says nothing while the model is working by itself", () => {
    const t = new SkyTask();
    expect(t.quiet()).toBeNull();
    t.stepStarted();
    expect(t.quiet()).toBeNull();
    expect(t.stepEnded()).toBe(SKY_TASK.stallMs);
    const ticket = t.quiet()!;
    // The model went on to its next action before the check came due.
    t.stepStarted();
    expect(t.check(ticket)).toBeNull();
  });
  it("tells the model to carry on when it ends its turn part-way", () => {
    const t = new SkyTask();
    t.stepStarted(); t.stepEnded();
    const ticket = t.quiet()!;
    expect(t.check(ticket)).toBe("nudge");
    expect(t.active).toBe(true);
    // The same ticket is never honoured twice.
    expect(t.check(ticket)).toBeNull();
  });
  it("carries on after a sound cut the model off in the middle of a step", () => {
    const t = new SkyTask();
    t.stepStarted();
    t.interrupted();
    expect(t.quiet()).toBeNull();
    expect(t.stepEnded()).toBe(SKY_TASK.afterCutMs);
    expect(t.check(t.quiet()!)).toBe("nudge");
  });
  it("waits when the user or the model says something in the meantime", () => {
    const t = new SkyTask();
    t.stepStarted(); t.stepEnded();
    const ticket = t.quiet()!;
    t.activity();
    expect(t.check(ticket)).toBeNull();
    expect(t.active).toBe(true);
  });
  it("gives up after reminders that led to no action, and starts counting afresh after one that did", () => {
    const t = new SkyTask();
    t.stepStarted(); t.stepEnded();
    for (let i = 0; i < SKY_TASK.maxNudges; i++) expect(t.check(t.quiet()!)).toBe("nudge");
    expect(t.check(t.quiet()!)).toBe("give-up");
    expect(t.active).toBe(false);
    t.stepStarted(); t.stepEnded();
    expect(t.check(t.quiet()!)).toBe("nudge");
    t.stepStarted(); t.stepEnded();
    for (let i = 0; i < SKY_TASK.maxNudges; i++) expect(t.check(t.quiet()!)).toBe("nudge");
  });
  it("is over once it is finished or stopped, and counts its steps", () => {
    const t = new SkyTask();
    t.stepStarted(); t.stepEnded(); t.stepStarted(); t.stepEnded();
    expect(t.steps).toBe(2);
    const ticket = t.quiet()!;
    t.end();
    expect(t.check(ticket)).toBeNull();
    expect(t.quiet()).toBeNull();
    expect(t.steps).toBe(0);
  });
  it("tells the model how to end a task, and how to carry on, in words that fit any request", () => {
    const acting = buildSkyInstruction({ userName: "", memories: [], customInstructions: "", drive: true });
    expect(acting).toMatch(/One request is one task/);
    expect(acting).toMatch(/call finish with outcome done/);
    expect(acting).toMatch(/never ask permission or whether to continue/);
    expect(acting).toMatch(/controls now on the screen, each as "name" x,y/);
    expect(SKY_CONTINUE).toMatch(/not finished[^]*do the next action now[^]*outcome stopped[^]*need_user/);
    expect(skyOutcome("need_user")).toBe("need_user");
    expect(skyOutcome("whatever")).toBe("done");
  });
});
