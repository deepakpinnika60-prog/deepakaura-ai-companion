import { describe, expect, it } from "vitest";
import { buildSkyInstruction, buildSkySetup, describeAction, parseAction, parseMark, parseNote, parsePath, skyNote, skySpeed, skyTools, type SkyAction } from "./skyProtocol";
import { judgeAction, looksLikeCard, type SkyHistory, actionKey } from "./skyGuard";
import { inkState, shortcutLabel } from "./skyDesktop";
import { sameScreen } from "./skyDrive";
import { parseLiveConfig } from "../auraLiveConfig";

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
    expect(names(true)).toContain("act");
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
    expect(judgeAction(click("field", { risk: "credential" }), ctx()).code).toBe("credential");
    expect(looksLikeCard("4111111111111111")).toBe(true);
    expect(looksLikeCard("4111111111111112")).toBe(false);
    expect(looksLikeCard("order 12345")).toBe(false);
  });
  it("lets ordinary text through", () => {
    expect(judgeAction({ action: "type", text: "best wireless mouse", target: "Search box", risk: "none" }, ctx()).decision).toBe("run");
  });
  it("pauses for the user's review before anything hard to undo", () => {
    for (const target of ["Pay now", "Send", "Delete file", "Place order", "Install", "Sign in", "పంపు"]) expect(judgeAction(click(target), ctx()).decision).toBe("review");
    expect(judgeAction(click("Continue", { risk: "submit" }), ctx()).decision).toBe("review");
    expect(judgeAction({ action: "key", keys: "%{F4}", target: "window", risk: "none" }, ctx()).decision).toBe("review");
    expect(judgeAction(click("Search results"), ctx()).decision).toBe("run");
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
  it("stops a repeated action and a runaway burst", () => {
    const a = click("Next");
    const twice = [{ key: actionKey(a), at: 999_000 }, { key: actionKey(a), at: 999_500 }];
    expect(judgeAction(a, ctx({ history: twice })).code).toBe("repeat");
    expect(judgeAction(click("Next", { x: 0.9 }), ctx({ history: twice })).decision).toBe("run");
    const burst = Array.from({ length: 30 }, (_, i) => ({ key: `k${i}`, at: 990_000 + i }));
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
    const state = inkState([old, mark], [note], 3000, { cursor: null, click: 2, review: null });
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
