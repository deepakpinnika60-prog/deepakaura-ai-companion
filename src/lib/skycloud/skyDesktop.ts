/**
 * Sky Cloud's link to the AURA desktop app (desktop/preload.cjs). The app owns what a web page
 * cannot have: the bar window that floats over every app, screen capture with no picker, the
 * see-through layer for ink and Sky Cloud's own pointer, and the global shortcut and Esc.
 * In a normal browser tab there is no bridge and Sky Cloud does not run.
 */
import type { SkyMark, SkyNote } from "./skyProtocol";

export const SKY_SHORTCUTS = ["Control+Space", "Alt+Space", "Control+Shift+Space", "Control+Alt+S"] as const;
export const SKY_DEFAULT_SHORTCUT = "Control+Space";

export type SkyDesktopInfo = { version: number; platform: string; consent: boolean; shortcut: string; shortcutOk: boolean; canAct: boolean };
/** The app version from which Sky Cloud clicks and types through the app itself. */
export const SKY_APP_VERSION = 3;
/** From this app version on, the app itself judges every step, shows its own approval card and keeps a record. */
export const SKY_APP_GATED = 7;
/** The newest app. */
/** From this app version on, clicks go to numbered controls and are checked first, keys are pressed by name (the Windows key included) and the pointer on the screen rides on the real one. */
export const SKY_APP_MARKS = 8;
export const SKY_APP_LATEST = 14;
/** One action for the laptop: positions are 0-1 of the main screen. */
export type SkyDeskAction = { type: string; points?: number[]; target?: string; nx?: number; ny?: number; nx2?: number; ny2?: number; text?: string; keys?: string; amount?: number; url?: string; app?: string; ms?: number; glide?: number; clear?: boolean; /** Aimed at one listed control: if it is gone, nothing is pressed. */ strict?: boolean; op?: string; path?: string; to?: string; cmd?: string; cwd?: string; /** What the step is about and what the model said it is, for the app's own rules. */ about?: string; risk?: string };
export type SkyDeskReply = { ok: boolean; result?: string; error?: string; paused?: boolean; /** Where a click really landed, 0-1 of the main screen. */ at?: { x: number; y: number }; /** The controls on the screen after the step. */ seen?: string; /** The app already waited for the screen to react. */ settled?: boolean; /** Why the app said no. */ detail?: string; /** The screen's controls differ from before the step. */ changed?: boolean; /** The app looked for the file afterwards. */ verified?: boolean; check?: string };
/** One line of the laptop's own record of what Sky Cloud did. */
export type SkyAuditLine = { at: string; type: string; level: string; outcome: string; op?: string; on?: string; cmd?: string; path?: string; to?: string; app?: string; site?: string; keys?: string; chars?: number; note?: string };
export type SkyDesktopEvent =
  | { type: "shown" | "hidden" | "escape" | "user-input" }
  | { type: "removed"; id: string }
  | { type: "review"; ok: boolean };

export type SkyInkState = {
  marks: { id: string; kind: SkyMark["kind"]; x: number; y: number; w?: number; h?: number; path?: number[]; label?: string; tone: SkyMark["tone"]; ttl: number }[];
  notes: { id: string; text: string; x?: number; y?: number; color: string; background: string; size: string; ttl: number }[];
  /** Sky Cloud's own pointer: where it is going and how long the glide takes. */
  cursor: { x: number; y: number; ms: number; label?: string } | null;
  /** Bumped once per click so the layer shows a ripple. */
  click: number;
  review: { id: number; text: string; x?: number; y?: number } | null;
  /** A task is running: the edge of the screen glows so it is plain who is in control. */
  glow: boolean;
};

export type SkyDesktop = {
  info(): Promise<SkyDesktopInfo>;
  setup(o: { consent?: boolean; shortcut?: string }): Promise<SkyDesktopInfo>;
  open(): Promise<boolean>;
  hide(): void;
  /** The bar reports its height so the window fits it exactly. */
  resize(height: number): void;
  ink(state: SkyInkState): void;
  /** While busy the app listens for Esc everywhere and watches the user's mouse. */
  busy(on: boolean): void;
  /** Sky Cloud is about to move the pointer itself for this long; do not report it as the user. */
  acting(ms: number): void;
  /** The current link to this laptop's controls, from app versions that can hand it over. */
  pairToken?(): Promise<string>;
  /** Whether this laptop is ready to be clicked and typed on (current app versions). */
  control?(): Promise<SkyDeskReply>;
  /** Does one action on this laptop, through the app's own helper (current app versions). */
  act?(a: SkyDeskAction): Promise<SkyDeskReply>;
  /** Shows the app's own approval card for this exact action; resolves ok only after the user clicked Do it on that card. */
  review?(a: SkyDeskAction): Promise<SkyDeskReply>;
  cancelReview?(): void;
  audit?(): Promise<SkyAuditLine[]>;
  onEvent(cb: (e: SkyDesktopEvent) => void): () => void;
};

export function skyDesktop(): SkyDesktop | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as unknown as { auraDesktop?: { sky?: SkyDesktop } }).auraDesktop?.sky;
  return bridge && typeof bridge.info === "function" ? bridge : null;
}

/** "Control+Space" → "Ctrl + Space" for people. */
export const shortcutLabel = (s: string) => s.split("+").map((k) => (k === "Control" ? "Ctrl" : k)).join(" + ");

export function inkState(marks: SkyMark[], notes: SkyNote[], now: number, rest: Pick<SkyInkState, "cursor" | "click" | "review" | "glow">): SkyInkState {
  const left = (born: number, ttl: number) => Math.max(0, ttl - (now - born));
  return {
    marks: marks.filter((m) => left(m.born, m.ttl) > 0).map((m) => ({
      id: m.id, kind: m.kind, x: m.x, y: m.y, tone: m.tone, ttl: left(m.born, m.ttl),
      ...(m.w !== undefined ? { w: m.w } : {}), ...(m.h !== undefined ? { h: m.h } : {}), ...(m.path ? { path: m.path } : {}), ...(m.label ? { label: m.label } : {}),
    })),
    notes: notes.filter((n) => left(n.born, n.ttl) > 0).map((n) => ({
      id: n.id, text: n.text, color: n.color, background: n.background, size: n.size, ttl: left(n.born, n.ttl),
      ...(n.x !== undefined && n.y !== undefined ? { x: n.x, y: n.y } : {}),
    })),
    ...rest,
  };
}
