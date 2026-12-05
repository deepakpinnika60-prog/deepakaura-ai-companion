import { describe, expect, it } from "vitest";
import { photoName, pictureSubject } from "./wikiPictures.server";

describe("pictureSubject", () => {
  it("keeps only the subject of a conversational question", () => {
    expect(pictureSubject("tell about house")).toBe("house");
    expect(pictureSubject("What is Saturn?")).toBe("Saturn");
    expect(pictureSubject("తాజ్ మహల్ గురించి చెప్పు")).toBe("తాజ్ మహల్");
  });
});

describe("photoName", () => {
  it("turns a Wikipedia file title into what the photo shows", () => {
    expect(photoName("File:Inside_borra_caves.jpg")).toBe("Inside borra caves");
    expect(photoName("File:Coffee_Museum,_Araku_Valley.jpg")).toBe("Coffee Museum, Araku Valley");
  });
});
