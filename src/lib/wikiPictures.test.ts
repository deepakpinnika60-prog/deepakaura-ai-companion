import { describe, expect, it } from "vitest";
import { pictureSubject } from "./wikiPictures.server";

describe("pictureSubject", () => {
  it("keeps only the subject of a conversational question", () => {
    expect(pictureSubject("tell about house")).toBe("house");
    expect(pictureSubject("What is Saturn?")).toBe("Saturn");
    expect(pictureSubject("తాజ్ మహల్ గురించి చెప్పు")).toBe("తాజ్ మహల్");
  });
});
