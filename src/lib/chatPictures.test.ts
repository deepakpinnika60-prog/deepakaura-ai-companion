import { afterEach, describe, expect, it, vi } from "vitest";
import { parseWebPictures, requestsImageGeneration, visualSearchQuery, wantsWebPictures } from "./chatPictures";
import { parseTavily, tavilySearch } from "./tavily.server";
import { researchNeeded } from "./chatAgent.server";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe("retrieved answer pictures", () => {
  it("keeps planet research scientific unless astrology is explicitly requested", () => {
    expect(visualSearchQuery("శని గ్రహం గురించి చెప్పు")).toContain("NASA -astrology -horoscope");
    expect(visualSearchQuery("శని గ్రహం జ్యోతిషం గురించి చెప్పు")).toBe("శని గ్రహం జ్యోతిషం గురించి చెప్పు");
  });
  it("treats show/find photographs as retrieval, not generation", () => {
    for (const query of ["Show me a photo of Saturn", "Find a picture of Charminar", "శని గ్రహం గురించి ఫోటోలతో చెప్పు", "చార్మినార్ ఫోటో కావాలి"]) {
      expect(requestsImageGeneration(query)).toBe(false);
      expect(wantsWebPictures(query)).toBe(true);
      expect(researchNeeded(query, true)).toBe(true);
    }
    expect(requestsImageGeneration("Generate an image of Saturn")).toBe(true);
    expect(wantsWebPictures("Generate an image of Saturn")).toBe(false);
    expect(wantsWebPictures("శని గ్రహం గురించి ఫోటో చూపించు; కొత్త చిత్రం జనరేట్ చేయవద్దు.")).toBe(true);
  });
  it("decides on its own to show pictures for concrete subjects, like ChatGPT", () => {
    for (const q of ["Explain how the human heart works", "Who was APJ Abdul Kalam?", "తాజ్ మహల్ చరిత్ర చెప్పు", "కిరణజన్య సంయోగక్రియ వివరించు", "What is a tsunami?"]) expect(wantsWebPictures(q)).toBe(true);
    for (const q of ["Write an email to my boss", "What is 17% of 2450?", "Should I learn Python or Java?", "ఈ వాక్యాన్ని ఇంగ్లీష్ లోకి అనువదించు"]) expect(wantsWebPictures(q)).toBe(false);
    expect(wantsWebPictures("tell about house")).toBe(true);
    // Bare entities are decided semantically by the authenticated gate, never by length.
    for (const q of ["tiger", "laptop", "black hole", "bro", "sare", "hmm"]) expect(wantsWebPictures(q)).toBe(false);
    for (const q of ["hi", "how are you", "who are you"]) expect(wantsWebPictures(q)).toBe(false);
  });
  it("does not retrieve pictures for arithmetic, app building or text-only requests", () => {
    expect(wantsWebPictures("8+8")).toBe(false);
    expect(wantsWebPictures("Build a photo gallery app")).toBe(false);
    expect(wantsWebPictures("Explain Saturn without images")).toBe(false);
  });
  it("accepts only described, deduplicated HTTPS pictures", () => {
    const picture = { url: "https://images.example.org/saturn.jpg", description: "Saturn's rings" };
    expect(parseWebPictures([picture, picture, { ...picture, url: "javascript:alert(1)" }, { url: "https://example.org/no-caption.jpg" }])).toEqual([picture]);
    expect(parseTavily({ results: [{ url: "https://science.nasa.gov/saturn", title: "Saturn" }], images: [picture] })[0]?.pictures).toEqual([picture]);
  });
  it("reuses the existing Tavily request for images without another search", async () => {
    vi.stubEnv("TAVILY_API_KEY", "test-key");
    const request = vi.fn(async (_url: string, options?: RequestInit) => {
      expect(JSON.parse(String(options?.body))).toMatchObject({ include_images: true, include_image_descriptions: true });
      return Response.json({ results: [] });
    });
    vi.stubGlobal("fetch", request);
    await tavilySearch("Saturn photos", 4, new AbortController().signal, true);
    expect(request).toHaveBeenCalledOnce();
  });
});
import { describe as d2, it as i2, expect as e2 } from "vitest";
d2("concept diagrams", () => {
  i2("fetches diagrams for science explanations, not code", () => {
    e2(wantsWebPictures("explain the structure of an atom")).toBe(true);
    e2(wantsWebPictures("క్వాంటం ఫిజిక్స్ గురించి వివరించు")).toBe(true);
    e2(wantsWebPictures("build a calculator app")).toBe(false);
  });
});
