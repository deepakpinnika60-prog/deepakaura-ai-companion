import { describe, expect, it } from "vitest";
import { wantsLivePage, livePageIssues, wantsDataExecution, needsAnswerReview } from "./chatIntent";
import { classifyTask } from "./auraFleet.server";
import { researchNeeded, rankSources } from "./chatAgent.server";
import { responseDepth } from "./chatQuality";
import { recallMemoryGraph } from "./memoryGraph";

describe("shared output decisions", () => {
  it.each([
    "Build me a working calculator", "budget splitter chey", "space quiz tayaru chey",
    "బడ్జెట్ స్ప్లిటర్ తయారు చేయి", "అంతరిక్షం మీద క్విజ్ యాప్ చేయి", "నోట్స్ బోర్డ్ యాప్ కావాలి",
    "బడ్జెట్ స్ప్లిటర్ తయారు చేయండి", "space quiz tayaaru cheyandi", "Build a quiz about space",
  ])("builds an explicitly requested tool: %s", question => {
    expect(wantsLivePage(question)).toBe(true);
    expect(classifyTask([{ role: "user", content: question }])).toBe("code");
  });
  it.each([
    "What is a calculator?", "budget splitter gurinchi cheppu", "కాలిక్యులేటర్ అంటే ఏంటి?",
    "Quiz me about space one question at a time", "నన్ను అంతరిక్షం గురించి ప్రశ్నలు అడుగు",
    "Explain how a game works", "python lo calculator rayi", "Calculate 8+8", "space quiz",
    "యాప్ గురించి వివరణ ఇవ్వు", "budget splitter gurinchi explanation ivvu", "Quiz app: just explain, no code",
  ])("keeps normal chat or a named language out of Canvas: %s", question => {
    expect(wantsLivePage(question)).toBe(false);
  });
  it("routes discussion about an app as reasoning rather than code", () => {
    expect(classifyTask([{ role: "user", content: "Explain how a calculator works" }])).toBe("reasoning");
  });
  it("rejects descriptions instead of requested interactive apps", () => {
    expect(livePageIssues("బడ్జెట్ స్ప్లిటర్ తయారు చేయి", "బడ్జెట్ స్ప్లిటర్ ఖర్చులను పంచుతుంది.")).toHaveLength(1);
    expect(livePageIssues("Build a calculator", "```html calculator.html\n<html><input><button>8</button></html>\n```")).toEqual([]);
    expect(livePageIssues("Explain a calculator", "It adds numbers.")).toEqual([]);
  });
  it("keeps app charts distinct from executed analysis", () => {
    expect(wantsDataExecution("Build an interactive dashboard with a plot")).toBe(false);
    expect(wantsDataExecution("ఈ డేటా విశ్లేషణ చేసి గ్రాఫ్ గీయి")).toBe(true);
    expect(wantsDataExecution("run python to total these rows")).toBe(true);
  });
  it("reviews difficult logic without adding calls to simple questions", () => {
    expect(needsAnswerReview("Prove this algorithm correctness", "reasoning", false, [])).toBe(true);
    expect(needsAnswerReview("calculate 8 + 8", "reasoning", false, [])).toBe(false);
    expect(needsAnswerReview("build a game", "code", false, [])).toBe(false);
    expect(needsAnswerReview("build a game", "code", false, ["invalid JavaScript"])).toBe(true);
  });
  it("grounds Telugu freshness but skips retrieval for interactive builds", () => {
    expect(researchNeeded("ఈరోజు తాజా వార్తలు ఏంటి?", true)).toBe(true);
    expect(researchNeeded("ippudu petrol price entha", true)).toBe(true);
    expect(researchNeeded("Build a current news quiz app", true)).toBe(false);
    expect(researchNeeded("ఈరోజు తాజా వార్తలు ఏంటి?", false)).toBe(false);
  });
  it("filters invalid source URLs and deduplicates final evidence", () => {
    const source = { title: "Evidence", snippet: "evidence", url: "https://example.org/study" };
    expect(rankSources([source, source, { ...source, url: "javascript:alert(1)" }], "evidence")).toEqual([source]);
  });
  it("honors short and detailed requests in Roman Telugu", () => {
    expect(responseDepth("chinnaga cheppu")).toBe("brief");
    expect(responseDepth("poorthiga vivaranga cheppu")).toBe("complete");
  });
  it("does not retrieve a saved credential into future answers", () => {
    const credential = "[preference] my password is private-value";
    expect(recallMemoryGraph([credential], "password")).not.toContain(credential);
  });
});