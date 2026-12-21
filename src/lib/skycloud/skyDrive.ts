/** Shadow executor: turns an approved action into a call to the AURA app on the user's own laptop. */
import { autoPairDesktop, desktopCall, desktopStatus, desktopToken, setDesktopToken } from "../auraDesktop";
import { skyDesktop, SKY_APP_MARKS, type SkyDeskAction } from "./skyDesktop";
import { isAimed, isSkyTool, linkKind, type SkyAction } from "./skyProtocol";

/** `direct` means the desktop app carries the actions itself: no pairing, and the screen it sees is the screen it clicks. */
export type SkyCompanion = { host: string; paused: boolean; width: number; height: number; direct?: true; /** The desktop app's version, when it said. */ version?: number };
/** From this app version on, typing clicks its box first, windows can be read as text and app links open. */
const SKY_APP_TYPES_IN_PLACE = 5;
/** From this app version on, files, commands, the clipboard and window layout are done directly, and long text can be pasted. */
const SKY_APP_TOOLS = 6;
const NEEDS_NEWER = "needs the newer AURA app; the user can get it from auramax.space/download.";
/** How much of a step's answer is kept: a file, a command's output and the clipboard can be long. */
const kept = (a: SkyAction) => (isSkyTool(a.action) ? 60_000 : a.action === "read" ? 3200 : a.action === "look" ? 12_000 : 900);
/** The laptop's controls dropped out mid-task; they are looked up again before the next action. */
export class SkyLinkLost extends Error {}
/** The desktop app wants the user's yes on its own card before it does this step. */
export class SkyNeedsApproval extends Error {}
/** A policy/rate refusal must not trigger an alternative route around the gate. */
export class SkyBlocked extends Error {}

export const SKY_OUTDATED = "This AURA app is too old to click and type. Install the new one from auramax.space/download, then open Shadow again.";
const HELPER_DOWN = "The AURA app's helper is not running. Quit AURA from its tray icon and open it again.";

/** What the desktop app said is wrong, in words for the user. */
export function controlProblem(code: string | undefined): string {
  if (code === "windows") return "Clicking and typing works on Windows only for now.";
  if (code === "shell") return "Windows PowerShell did not start on this laptop, so Shadow can't click or type. Restart the laptop and try again.";
  return HELPER_DOWN;
}
export type SkyCompanionLink = { companion: SkyCompanion | null; problem: string };

/** Why the laptop's controls could not be reached, in words for the user. */
export function companionProblem(e: unknown): string {
  const m = e instanceof Error ? e.message : "";
  if (/windows only/i.test(m)) return "Clicking and typing works on Windows only for now.";
  if (/already paired|not paired|wrong pairing/i.test(m)) return "This laptop's controls are linked to another browser. Restart the AURA desktop app to link them again.";
  if (/failed to fetch|networkerror|load failed/i.test(m)) return "The AURA desktop app's helper is not running. Close AURA fully and open it again.";
  return "Shadow can't reach this laptop's controls. Close AURA fully and open it again.";
}

/**
 * Finds the AURA app on this laptop and links to it. The desktop app owns the helper, so when the
 * saved link is missing or stale it hands this page the current one.
 */
export async function linkCompanion(): Promise<SkyCompanionLink> {
  const look = async (): Promise<SkyCompanion> => {
    const status = (await desktopStatus()) as { host: string; paused: boolean };
    // One screenshot tells us the companion's own pixel grid (older versions click in these pixels).
    const shot = await desktopCall<{ width: number; height: number }>("/screenshot", {});
    return { host: status.host, paused: status.paused, width: shot.width, height: shot.height };
  };
  const desk = skyDesktop();
  if (desk?.act && desk.control) {
    try {
      const r = await desk.control();
      if (!r.ok) return { companion: null, problem: controlProblem(r.error) };
      const version = await desk.info().then((i) => i?.version, () => undefined);
      return { companion: { host: "this laptop", paused: r.paused === true, width: 0, height: 0, direct: true, ...(typeof version === "number" ? { version } : {}) }, problem: "" };
    } catch {
      return { companion: null, problem: HELPER_DOWN };
    }
  }
  // Older app versions: the page talks to the helper itself and needs its link.
  const failed = (e: unknown) => ({ companion: null, problem: desk ? SKY_OUTDATED : companionProblem(e) });
  try {
    if (!desktopToken()) await autoPairDesktop();
    return { companion: await look(), problem: "" };
  } catch (first) {
    try {
      const token = await skyDesktop()?.pairToken?.();
      if (token && token !== desktopToken()) { setDesktopToken(token); return { companion: await look(), problem: "" }; }
    } catch (second) {
      return failed(second);
    }
    return failed(first);
  }
}

/** Finds the AURA app on this laptop. Null when it is not installed, not running or not reachable. */
export const findCompanion = async (): Promise<SkyCompanion | null> => (await linkCompanion()).companion;

/** True when the shared screen and the laptop's main screen have the same shape (within 3%). */
export function sameScreen(frameW: number, frameH: number, c: { width: number; height: number }): boolean {
  if (!frameW || !frameH || !c.width || !c.height) return false;
  return Math.abs(frameW / frameH - c.width / c.height) / (c.width / c.height) < 0.03;
}

/** `seen` is the list of controls on the screen after the step; `settled` means the app already waited for the screen to react. */
export type SkyStep = { detail: string; at?: { x: number; y: number }; seen?: string; settled?: boolean; changed?: boolean; verified?: boolean; check?: string };

/**
 * One action as the desktop app is asked for it. The app rebuilds it from scratch and judges it by its own rules;
 * `about` and `risk` only ever make that judgement stricter.
 */
export function deskAction(a: SkyAction, o: { glide?: number | undefined; aimed?: boolean } = {}): SkyDeskAction {
  const aimed = o.aimed ?? isAimed(a);
  return {
    type: a.action, ms: 900, ...(a.points ? { points: a.points } : {}), ...(a.target && aimed ? { target: a.target } : {}),
    // The real pointer travels to the spot in this time, alongside Shadow's own.
    ...(o.glide && aimed ? { glide: o.glide } : {}), ...(a.clear ? { clear: true } : {}), ...(a.strict && aimed && a.target ? { strict: true } : {}),
    ...(a.x !== undefined && (aimed || a.action !== "type") ? { nx: a.x } : {}), ...(a.y !== undefined && (aimed || a.action !== "type") ? { ny: a.y } : {}),
    ...(a.x2 !== undefined ? { nx2: a.x2 } : {}), ...(a.y2 !== undefined ? { ny2: a.y2 } : {}),
    ...(a.text !== undefined ? { text: a.text } : {}), ...(a.keys ? { keys: a.keys } : {}),
    ...(a.amount !== undefined ? { amount: a.amount } : {}), ...(a.url ? { url: a.url } : {}), ...(a.app ? { app: a.app } : {}),
    ...(a.op ? { op: a.op } : {}), ...(a.path ? { path: a.path } : {}), ...(a.to ? { to: a.to } : {}), ...(a.cmd ? { cmd: a.cmd } : {}), ...(a.cwd ? { cwd: a.cwd } : {}),
    ...(a.target || a.about ? { about: `${a.target} ${a.about ?? ""}`.trim().slice(0, 160) } : {}), ...(a.risk !== "none" ? { risk: a.risk } : {}),
  };
}

/** Does one action and says what happened; for a click, also where it really landed. */
export async function runStep(asked: SkyAction, c: SkyCompanion, glide?: number): Promise<SkyStep> {
  let a = asked;
  if (c.direct) {
    const act = skyDesktop()?.act;
    if (!act) throw new SkyLinkLost("The laptop's controls are not available.");
    // An app from before typing-in-place: the box is clicked as a step of its own, and what it cannot do is said plainly.
    if ((a.action === "stroke" || (a.action === "files" && a.op === "organize")) && (c.version ?? 0) < 14) throw new Error("Drawing paths and bulk organization require desktop version 14. No action was done.");
    const old = (c.version ?? SKY_APP_TYPES_IN_PLACE) < SKY_APP_TYPES_IN_PLACE;
    if (old && a.action === "read") throw new Error("Reading a window's words needs the newer AURA app. Go by the newest frame and the controls list.");
    if (old && a.action === "open_url" && linkKind(a.url) === "app") throw new Error("App links need the newer AURA app. Open the app by name with open_app instead.");
    const untooled = (c.version ?? SKY_APP_TOOLS) < SKY_APP_TOOLS;
    if (untooled && isSkyTool(a.action)) throw new Error(`Working on files, running commands, the clipboard and arranging windows ${NEEDS_NEWER} Meanwhile do it through the windows on the screen.`);
    if (untooled && (a.text?.length ?? 0) > 2000) throw new Error(`Pasting more than 2000 characters at once ${NEEDS_NEWER} Meanwhile paste it in parts of under 2000 characters.`);
    // An app from before keys were pressed by name: the Windows key cannot be held, and a space is written as itself.
    if ((c.version ?? SKY_APP_MARKS) < SKY_APP_MARKS && a.keys) {
      if (a.keys.includes("#")) throw new Error(`Shortcuts with the Windows key ${NEEDS_NEWER} Meanwhile use the Start menu (key ctrl+esc) or open_app.`);
      a = { ...a, keys: a.keys.replace(/\{SPACE\}/g, " ") };
    }
    const aimed = isAimed(a) && !(old && a.action === "type");
    if (old && a.action === "type" && isAimed(a)) {
      const r = await act({ type: "click", ms: 900, nx: a.x!, ny: a.y!, ...(a.target ? { target: a.target } : {}), ...(glide ? { glide } : {}) });
      if (!r.ok) throw new Error(String(r.error ?? "The box could not be clicked.").slice(0, 300));
    }
    const r = await act(deskAction(a, { glide, aimed }));
    if (r.ok) return {
      detail: String(r.result ?? "done").slice(0, kept(a)), ...(r.at ? { at: r.at } : {}), ...(r.seen ? { seen: String(r.seen).slice(0, 12_000) } : {}), ...(r.settled ? { settled: true } : {}),
      ...(typeof r.changed === "boolean" ? { changed: r.changed } : {}), ...(typeof r.verified === "boolean" ? { verified: r.verified } : {}), ...(r.check ? { check: String(r.check).slice(0, 200) } : {}),
    };
    // The app's own gate said no. Its word is final: "approval" means the user must say yes on the app's card first.
    if (r.error === "approval") throw new SkyNeedsApproval(String(r.detail ?? "This step needs your approval."));
    if (r.error === "policy") throw new SkyBlocked(`The AURA app refused this step. ${String(r.detail ?? "").slice(0, 200)} Do not try another way to the same effect.`);
    if (r.error === "rate") throw new SkyBlocked("Too many steps in a minute. Pause, look at the screen, then go on more slowly.");
    if (r.error === "helper" || r.error === "timeout") throw new SkyLinkLost("The laptop's controls stopped answering. Check the screen, then try once more.");
    throw new Error(r.error === "invalid" ? "That action was not understood." : String(r.error ?? "The step failed.").slice(0, 300));
  }
  if (a.action === "stroke") throw new Error("Drawing paths require the current desktop app.");
  if (a.action === "look" || a.action === "read") return { detail: "" };
  if (isSkyTool(a.action)) throw new Error(`Working on files, running commands, the clipboard and arranging windows ${NEEDS_NEWER}`);
  const px = (v: number | undefined, size: number) => (v === undefined ? undefined : Math.round(v * size));
  const body = {
    type: a.action,
    // nx/ny (0-1) for current app versions, x/y in the companion's screenshot pixels for older ones.
    nx: a.x, ny: a.y, nx2: a.x2, ny2: a.y2,
    x: px(a.x, c.width), y: px(a.y, c.height), x2: px(a.x2, c.width), y2: px(a.y2, c.height),
    text: a.text, keys: a.keys, amount: a.amount, url: a.url, app: a.app, target: a.target, ms: 900,
  };
  const { result } = await desktopCall<{ result: string }>("/action", body);
  return { detail: String(result).slice(0, 600) };
}

export const runAction = async (a: SkyAction, c: SkyCompanion): Promise<string> => (await runStep(a, c)).detail;
