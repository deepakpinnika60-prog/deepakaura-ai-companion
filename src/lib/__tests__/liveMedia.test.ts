import { expect, it } from "vitest";
import { liveMediaSource } from "../liveMedia";

it("keeps the camera off when Live opens", () => {
  expect(liveMediaSource("open")).toBe("off");
});
it("does not activate the camera when screen sharing ends", () => {
  expect(liveMediaSource("screen-ended")).toBe("off");
});
it("activates the camera only on the user's camera-on action", () => {
  expect(liveMediaSource("camera-on")).toBe("camera");
  expect(liveMediaSource("camera-off")).toBe("off");
});