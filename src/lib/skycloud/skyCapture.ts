/** Sky Cloud screen feed: one shared screen, sampled into JPEG frames only when it changed. Browser only. */
import { FrameSampler } from "../auraLiveSignal";
import type { SkySurface } from "./skyGuard";

const MAX_WIDTH = 1280;

type DisplayMedia = MediaDevices & { getDisplayMedia?: (c: Record<string, unknown>) => Promise<MediaStream> };

export const canShareScreen = () => typeof navigator !== "undefined" && !!(navigator.mediaDevices as DisplayMedia | undefined)?.getDisplayMedia;

/** Must be called directly inside a click. The AURA tab itself is left out of the picker. */
export async function pickScreen(): Promise<MediaStream> {
  const md = navigator.mediaDevices as DisplayMedia;
  if (!md?.getDisplayMedia) throw new Error("unsupported");
  return md.getDisplayMedia({ video: { frameRate: 5 }, audio: false, selfBrowserSurface: "exclude", surfaceSwitching: "include", monitorTypeSurfaces: "include" });
}

/** A part of the screen, as 0-1 of its width and height. */
export type SkyZoomArea = { x0: number; y0: number; x1: number; y1: number };

/** The part of the screen shown when looking closer at a spot: the same shape as the screen, kept inside it. */
export function zoomArea(x: number, y: number, factor?: number): SkyZoomArea {
  const f = Math.min(6, Math.max(2, Number.isFinite(factor) && factor ? Math.abs(factor as number) : 3));
  const size = 1 / f;
  const start = (v: number) => Math.min(1 - size, Math.max(0, (Number.isFinite(v) ? v : 0.5) - size / 2));
  const x0 = start(x), y0 = start(y);
  return { x0, y0, x1: x0 + size, y1: y0 + size };
}

/** Where the ruled lines go between two edges: round numbers on the 0-1000 grid, a handful of them. */
export function zoomLines(lo: number, hi: number): number[] {
  const a = lo * 1000, b = hi * 1000;
  const step = [5, 10, 20, 25, 50, 100].find((s) => (b - a) / s <= 8) ?? 100;
  const out: number[] = [];
  for (let v = Math.ceil(a / step) * step; v <= b + 1e-6; v += step) out.push(v);
  return out;
}

export class ScreenFeed {
  /** The newest sampled frame, for the preview and the zoom lens. */
  readonly canvas: HTMLCanvasElement;
  private video: HTMLVideoElement;
  private small: HTMLCanvasElement;
  private sampler = new FrameSampler();
  private stream: MediaStream | null = null;
  frameAt = 0;

  constructor(private onEnded: () => void) {
    this.canvas = document.createElement("canvas");
    this.small = document.createElement("canvas");
    this.small.width = 32; this.small.height = 24;
    this.video = document.createElement("video");
    this.video.muted = true;
    this.video.playsInline = true;
  }

  async start(stream: MediaStream) {
    this.stop();
    this.stream = stream;
    stream.getVideoTracks()[0]?.addEventListener("ended", () => { if (this.stream === stream) { this.stop(); this.onEnded(); } });
    this.video.srcObject = stream;
    await this.video.play().catch(() => {});
  }

  get active() { return !!this.stream; }
  get width() { return this.canvas.width; }
  get height() { return this.canvas.height; }

  /** What the user picked: only a whole monitor gives positions that match the real screen. */
  surface(): SkySurface {
    const s = (this.stream?.getVideoTracks()[0]?.getSettings() as { displaySurface?: string } | undefined)?.displaySurface;
    return s === "monitor" || s === "window" || s === "browser" ? s : "unknown";
  }

  /** The current frame as base64 JPEG when it changed (or `force`), else null. */
  grab(force = false): { jpeg: string; changed: boolean } | null {
    const v = this.video;
    if (!this.stream || !v.videoWidth) return null;
    const w = Math.min(MAX_WIDTH, v.videoWidth), h = Math.round((v.videoHeight / v.videoWidth) * w);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    const ctx = this.canvas.getContext("2d");
    const sample = this.small.getContext("2d", { willReadFrequently: true });
    if (!ctx || !sample) return null;
    ctx.drawImage(v, 0, 0, w, h);
    this.frameAt = performance.now();
    sample.drawImage(this.canvas, 0, 0, 32, 24);
    if (!this.sampler.shouldSend(sample.getImageData(0, 0, 32, 24).data, this.frameAt, force)) return null;
    const jpeg = this.canvas.toDataURL("image/jpeg", 0.7).split(",")[1];
    return jpeg ? { jpeg, changed: this.sampler.changed || force } : null;
  }

  /**
   * One part of the screen enlarged, taken from the full-size picture, with ruled lines labelled in
   * screen coordinates (0-1000): small or unlabelled things can be told apart and aimed at exactly.
   */
  zoom(area: SkyZoomArea): string | null {
    const v = this.video;
    if (!this.stream || !v.videoWidth) return null;
    const w = MAX_WIDTH, h = Math.round((v.videoHeight / v.videoWidth) * w);
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    const sw = (area.x1 - area.x0) * v.videoWidth, sh = (area.y1 - area.y0) * v.videoHeight;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(v, area.x0 * v.videoWidth, area.y0 * v.videoHeight, sw, sh, 0, 0, w, h);
    ctx.font = "600 15px system-ui, sans-serif";
    ctx.textBaseline = "top";
    const tag = (text: string, x: number, y: number) => {
      const tw = ctx.measureText(text).width + 8;
      ctx.fillStyle = "rgba(0,0,0,0.78)";
      ctx.fillRect(x, y, tw, 20);
      ctx.fillStyle = "#ffd28a";
      ctx.fillText(text, x + 4, y + 3);
    };
    ctx.strokeStyle = "rgba(255,150,40,0.55)";
    ctx.lineWidth = 1;
    for (const gx of zoomLines(area.x0, area.x1)) {
      const px = Math.round(((gx / 1000 - area.x0) / (area.x1 - area.x0)) * w) + 0.5;
      ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
      tag(`x ${Math.round(gx)}`, Math.min(w - 60, px + 2), 2);
    }
    for (const gy of zoomLines(area.y0, area.y1)) {
      const py = Math.round(((gy / 1000 - area.y0) / (area.y1 - area.y0)) * h) + 0.5;
      ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(w, py); ctx.stroke();
      tag(`y ${Math.round(gy)}`, 2, Math.min(h - 22, py + 2));
    }
    return c.toDataURL("image/jpeg", 0.82).split(",")[1] ?? null;
  }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.sampler.reset();
  }
}
