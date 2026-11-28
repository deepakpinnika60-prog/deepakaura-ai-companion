import { describe, expect, it } from "vitest";
import { addressesIn, wantsEmail } from "./chatMail";

describe("sending email from chat", () => {
  it("recognises a send request with an address", () => {
    expect(wantsEmail("send an email to ravi@gmail.com saying the meeting is at 5")).toBe(true);
    expect(wantsEmail("ravi@gmail.com ki meeting 5 ki ani mail pampu")).toBe(true);
    expect(wantsEmail("@Gmail priya@example.in happy birthday")).toBe(true);
  });
  it("ignores messages that only mention an address", () => {
    expect(wantsEmail("is ravi@gmail.com a valid address?")).toBe(false);
    expect(wantsEmail("send me a poem")).toBe(false);
  });
  it("reads addresses exactly as written", () => {
    expect(addressesIn("mail Ravi@Gmail.com, and priya@x.in.")).toEqual(["ravi@gmail.com", "priya@x.in"]);
  });
});
