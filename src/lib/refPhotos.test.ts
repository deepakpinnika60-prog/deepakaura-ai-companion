import { beforeEach, describe, expect, it } from "vitest";
import { loadRefPhotos, saveRefPhotos, wantsSelf, MAX_REF_PHOTOS } from "./refPhotos";

beforeEach(() => localStorage.clear());

describe("reference photos", () => {
  it("keeps at most 3 photos", () => {
    const p = "data:image/jpeg;base64,AAA";
    saveRefPhotos([p, p, p, p, p]);
    expect(MAX_REF_PHOTOS).toBe(3);
    expect(loadRefPhotos()).toHaveLength(3);
  });

  it("sends photos only when the request is about the user", () => {
    expect(wantsSelf("make an image of me as an astronaut")).toBe(true);
    expect(wantsSelf("draw myself on a beach")).toBe(true);
    expect(wantsSelf("generate an image of a red sports car")).toBe(false);
  });
});
