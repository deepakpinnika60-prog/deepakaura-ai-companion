import { describe, expect, it } from "vitest";
import { excludesAnswerPictures, excludesWebResearch, isTextComposition } from "./auraRequestPolicy";
import { wantsWebPictures } from "./chatPictures";
import { researchNeeded } from "./chatAgent.server";
import { classifyTask } from "./auraFleet.server";

describe("explicit output policy across routing, research and pictures", () => {
  it.each(["Explain a concept. No web research.", "Compare these facts without internet", "Search vaddu, explain chey", "వెబ్ వద్దు, వివరించు", "बिना इंटरनेट समझाओ"])("honors explicit web exclusion: %s", query => {
    expect(excludesWebResearch(query)).toBe(true); expect(researchNeeded(query, true)).toBe(false);
  });
  it.each(["Write a birthday message for my sister", "Draft a rescheduling email", "Compose a two-sentence greeting", "Na friend kosam encouragement message rayi", "రెండు వాక్యాల సందేశం రాయి", "दोस्त के लिए संदेश लिखो", "Escribe un mensaje en dos sentences", "اكتب رسالة قصيرة"])("original composition does not start optional retrieval: %s", query => {
    expect(isTextComposition(query)).toBe(true);
    expect(wantsWebPictures(query)).toBe(false);
    expect(researchNeeded(query, true)).toBe(false);
    expect(classifyTask([{ role: "user", content: query }])).toBe("creative");
  });
  it.each(["Explain a volcano without pictures", "Explain forests with no photographs", "Tell me about Rome; don't include any images", "Describe a telescope; avoid illustrations", "Explain an engine; skip diagrams", "Explain gravity, only text", "Explain monsoons, text-only", "చిత్రాలు లేకుండా భూమి గురించి చెప్పు", "Describe a butterfly, photos vaddu", "Explique el sol sin imágenes", "Explique la lune sans photos", "اشرح القمر بدون صور"])("media exclusion prevents optional picture work: %s", query => {
    expect(excludesAnswerPictures(query)).toBe(true);
    expect(wantsWebPictures(query)).toBe(false);
  });
  it.each(["Show me photographs of Saturn", "Explain how the heart works", "Explain photography", "Find an image of a forest; don't generate new artwork"])("retains actual public illustration requests: %s", query => {
    expect(excludesAnswerPictures(query)).toBe(false);
    expect(wantsWebPictures(query)).toBe(true);
  });
  it("keeps factual retrieval independent from picture exclusion", () => {
    expect(researchNeeded("Current weather in Hyderabad, no pictures", true)).toBe(true);
    expect(researchNeeded("Draft an article about today's election results", true)).toBe(true);
    expect(researchNeeded("Current weather in Hyderabad", false)).toBe(false);
  });
  it("does not turn programming scripts into a text-only creative task", () => {
    expect(classifyTask([{ role: "user", content: "Write a Python script to sort data" }])).toBe("code");
  });
});