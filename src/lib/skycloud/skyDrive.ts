/** Sky Cloud executor: turns an approved action into a call to the AURA app on the user's own laptop. */
import { autoPairDesktop, desktopCall, desktopStatus, desktopToken } from "../auraDesktop";
import type { SkyAction, SkyMark } from "./skyProtocol";

export type SkyCompanion = { host: string; paused: boolean; overlay: boolean; width: number; height: number };

/** Finds the AURA app on this laptop. Null when it is not installed, not running or not reachable. */
export async function findCompanion(): Promise<SkyCompanion | null> {
  try {
    if (!desktopToken()) await autoPairDesktop();
    const status = (await desktopStatus()) as { host: string; paused: boolean; overlay?: boolean };
    // One screenshot tells us the companion's own pixel grid (older versions click in these pixels).
    const shot = await desktopCall<{ width: number; height: number }>("/screenshot", {});
    return { host: status.host, paused: status.paused, overlay: status.overlay === true, width: shot.width, height: shot.height };
  } catch {
    return null;
  }
}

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
    text: a.text, keys: a.keys, amount: a.amount, url: a.url, ms: 900,
  };
  const { result } = await desktopCall<{ result: string }>("/action", body);
  return String(result).slice(0, 300);
}

/** Draws the marks on the real screen through the AURA app's see-through layer (when it has one). */
export function pushOverlay(marks: SkyMark[]) {
  void desktopCall("/overlay", { marks: marks.map((m) => ({ kind: m.kind, x: m.x, y: m.y, w: m.w, h: m.h, path: m.path, label: m.label, tone: m.tone, ttl: Math.max(0, m.ttl - (performance.now() - m.born)) })) }).catch(() => {});
}
