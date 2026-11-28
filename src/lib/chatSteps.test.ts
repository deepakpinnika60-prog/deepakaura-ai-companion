import { describe, expect, it } from "vitest";
import { nextStep, sourcesStep, workedFor } from "./chatSteps";

describe("chat work steps", () => {
  it("finishes the previous step when the next one starts", () => {
    const s = nextStep(nextStep([], "Understanding your question"), "Writing the answer");
    expect(s).toEqual([{ label: "Understanding your question", done: true }, { label: "Writing the answer", done: false }]);
  });
  it("names the number of sources read and the first two sites", () => {
    expect(sourcesStep(["https://www.thehindu.com/a", "https://ndtv.com/b", "https://x.org/c"])).toBe("Read 3 sources · thehindu.com, ndtv.com");
    expect(sourcesStep(["https://ndtv.com/b"])).toBe("Read 1 source · ndtv.com");
  });
  it("shows seconds under a minute and minutes after", () => {
    expect(workedFor(4200)).toBe("Worked for 4s");
    expect(workedFor(72_000)).toBe("Worked for 1m 12s");
  });
});
