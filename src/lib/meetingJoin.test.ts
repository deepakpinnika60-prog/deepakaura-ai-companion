import { describe, expect, it } from "vitest";
import { isLiveBotMeeting, pollDelay } from "./meetingJoin";

describe("meeting join checks", () => {
  it("checks every 2 seconds while AURA is joining or waiting to be admitted", () => {
    expect(pollDelay(undefined)).toBe(2000);
    expect(pollDelay("joining_call")).toBe(2000);
    expect(pollDelay("in_waiting_room")).toBe(2000);
  });
  it("checks every 5 seconds once AURA is in the call", () => {
    expect(pollDelay("in_call_recording")).toBe(5000);
  });
  it("treats a bot meeting without notes as live, and a finished one as not", () => {
    expect(isLiveBotMeeting({ botId: "abc" })).toBe(true);
    expect(isLiveBotMeeting({ botId: "abc", notes: {} })).toBe(false);
    expect(isLiveBotMeeting({})).toBe(false);
  });
});

import { auraRequest, hasRealDiscussion, humanLines } from "./meetingJoin";

describe("talking to AURA in Meet chat without @", () => {
  it("answers when a line starts by calling AURA", () => {
    expect(auraRequest("hey aura what's next")).toBe("what's next");
    expect(auraRequest("AURA, summarise please")).toBe("summarise please");
    expect(auraRequest("aura cheppu budget enta")).toBe("cheppu budget enta");
  });
  it("still answers @AURA and a question ending with aura", () => {
    expect(auraRequest("@AURA summary")).toBe("summary");
    expect(auraRequest("what did we decide, aura?")).toBe("what did we decide");
  });
  it("ignores a passing mention and AURA's own replies", () => {
    expect(auraRequest("the aura of the room was nice")).toBeNull();
    expect(auraRequest("AURA: here is the summary")).toBeNull();
    expect(auraRequest("hey aura", "AURA Notetaker")).toBeNull();
  });
});

describe("honest meeting notes", () => {
  it("treats silence or only AURA's greeting as no discussion", () => {
    expect(hasRealDiscussion("")).toBe(false);
    expect(hasRealDiscussion("AURA Notetaker: Hi, I'm AURA. I'm taking notes for this meeting.\nSpeaker 1: hello")).toBe(false);
  });
  it("counts a real conversation", () => {
    const talk = "Ravi: We agreed to launch the Telugu course on Monday and Priya will prepare the pricing sheet for the first two hundred students by Friday evening so marketing can start.";
    expect(hasRealDiscussion(talk)).toBe(true);
  });
  it("drops AURA's own lines from the transcript", () => {
    expect(humanLines("AURA: answer\nRavi: hi")).toEqual(["Ravi: hi"]);
  });
});
