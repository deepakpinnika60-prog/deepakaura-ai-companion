/** Sky Cloud executor: turns an approved action into a call to the AURA app on the user's own laptop. */
import { autoPairDesktop, desktopCall, desktopStatus, desktopToken, setDesktopToken } from "../auraDesktop";
import { skyDesktop } from "./skyDesktop";
import type { SkyAction } from "./skyProtocol";

export type SkyCompanion = { host: string; paused: boolean; width: number; height: number };
export type SkyCompanionLink = { companion: SkyCompanion | null; problem: string };

/** Why the laptop's controls could not be reached, in words for the user. */
export function companionProblem(e: unknown): string {
  const m = e instanceof Error ? e.message : "";
  if (/windows only/i.test(m)) return "Clicking and typing works on Windows only for now.";
  if (/already paired|not paired|wrong pairing/i.test(m)) return "This laptop's controls are linked to another browser. Restart the AURA desktop app to link them again.";
  if (/failed to fetch|networkerror|load failed/i.test(m)) return "The AURA desktop app's helper is not running. Close AURA fully and open it again.";
  return "Sky Cloud can't reach this laptop's controls. Close AURA fully and open it again.";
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
  try {
    if (!desktopToken()) await autoPairDesktop();
    return { companion: await look(), problem: "" };
  } catch (first) {
    try {
      const token = await skyDesktop()?.pairToken?.();
      if (token && token !== desktopToken()) { setDesktopToken(token); return { companion: await look(), problem: "" }; }
    } catch (second) {
      return { companion: null, problem: companionProblem(second) };
    }
    return { companion: null, problem: companionProblem(first) };
  }
}

/** Finds the AURA app on this laptop. Null when it is not installed, not running or not reachable. */
export const findCompanion = async (): Promise<SkyCompanion | null> => (await linkCompanion()).companion;

/** True when the shared screen and the laptop's main screen have the same shape (within 3%). */
export function sameScreen(frameW: number, frameH: number, c: { width: number; height: number }): boolean {
  if (!frameW || !frameH || !c.width || !c.height) return false;
  return Math.abs(frameW / frameH - c.width / c.height) / (c.width / c.height) < 0.03;
}

export async function runAction(a: SkyAction, c: SkyCompanion): Promise<string> {
  const px = (v: number | undefined, size: number) => (v === undefined ? undefined : Math.round(v * size));
  const body = {
    type: a.action,
    // nx/ny (0-1) for current app versions, x/y in the companion's screenshot pixels for older ones.
    nx: a.x, ny: a.y, nx2: a.x2, ny2: a.y2,
    x: px(a.x, c.width), y: px(a.y, c.height), x2: px(a.x2, c.width), y2: px(a.y2, c.height),
    text: a.text, keys: a.keys, amount: a.amount, url: a.url, app: a.app, ms: 900,
  };
  const { result } = await desktopCall<{ result: string }>("/action", body);
  return String(result).slice(0, 300);
}
