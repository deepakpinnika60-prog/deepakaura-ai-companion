export type LiveMediaSource = "camera" | "screen" | "off";

/** Opening Live or ending screen sharing never grants camera consent. */
export function liveMediaSource(event: "open" | "screen-ended" | "camera-on" | "camera-off"): LiveMediaSource {
  return event === "camera-on" ? "camera" : "off";
}