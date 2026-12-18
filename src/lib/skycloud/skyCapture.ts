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

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.sampler.reset();
  }
}
