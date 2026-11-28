import { describe, expect, it } from "vitest";
import { fenceWidgets, isSecretField, needsApproval, normalizeCondition, operatorLocked, parseAction, parsePrice, wantsOperator, watchTriggered } from "./operatorCore";

describe("Web Operator safety stops", () => {
  it("asks before paying or placing an order", () => {
    expect(needsApproval({ i: 1, tag: "button", t: "Proceed to Pay ₹1,299" })).toBe(true);
    expect(needsApproval({ i: 2, tag: "button", t: "Place Order" })).toBe(true);
    expect(needsApproval({ i: 3, tag: "button", t: "Book Now" })).toBe(true);
  });
  it("asks before an unlabelled final submit, but not before search", () => {
    expect(needsApproval({ i: 4, tag: "input", type: "submit", t: "" })).toBe(true);
    expect(needsApproval({ i: 5, tag: "button", type: "submit", t: "Search" })).toBe(false);
    expect(needsApproval({ i: 6, tag: "a", t: "Add to compare" })).toBe(false);
  });
  it("doesn't ask before signing in or sending an OTP", () => {
    expect(needsApproval({ i: 7, tag: "button", type: "submit", t: "Submit", login: 1 })).toBe(false);
    expect(needsApproval({ i: 8, tag: "button", type: "submit", t: "Log in" })).toBe(false);
    expect(needsApproval({ i: 9, tag: "button", t: "Send OTP" })).toBe(false);
    expect(needsApproval({ i: 10, tag: "button", t: "Pay ₹499", login: 1 })).toBe(true);
  });
  it("never types passwords, OTP or card numbers", () => {
    expect(isSecretField({ i: 1, tag: "input", type: "password" })).toBe(true);
    expect(isSecretField({ i: 2, tag: "input", t: "Enter OTP" })).toBe(true);
    expect(isSecretField({ i: 3, tag: "input", l: "Card Number" })).toBe(true);
    expect(isSecretField({ i: 4, tag: "input", l: "Full name" })).toBe(false);
    expect(isSecretField({ i: 5, tag: "input", t: "Code", secret: 1 })).toBe(true);
  });
});

describe("price watches", () => {
  it("reads Indian prices", () => {
    expect(parsePrice("₹1,29,999")).toBe(129999);
    expect(parsePrice("Rs. 899.50")).toBe(899.5);
  });
  it("alerts once when the price drops to the target", () => {
    expect(watchTriggered("below", 60000, { value: "₹64,999", number: 64999 }, { value: "₹59,999", number: 59999 })).toBe(true);
    expect(watchTriggered("below", 60000, { value: "₹59,999", number: 59999 }, { value: "₹58,999", number: 58999 })).toBe(false);
    expect(watchTriggered("below", 60000, { value: "₹64,999", number: 64999 }, { value: "₹62,000", number: 62000 })).toBe(false);
  });
  it("first reading of a change watch is only a baseline", () => {
    expect(watchTriggered("change", null, { value: null, number: null }, { value: "Sold out", number: null })).toBe(false);
    expect(watchTriggered("change", null, { value: "Sold out", number: null }, { value: "In stock", number: null })).toBe(true);
  });
  it("understands Tenglish conditions", () => {
    expect(normalizeCondition("price taggithe")).toBe("below");
    expect(normalizeCondition("tickets available")).toBe("available");
  });
});

describe("routing to the operator", () => {
  it("is an AURA Ultra feature only — even with /web", () => {
    expect(wantsOperator("compare prices of Pixel 9 on Amazon and Flipkart", "AURA Ultra")).toBe(true);
    expect(wantsOperator("compare prices of Pixel 9 on Amazon and Flipkart", "AURA Lite")).toBe(false);
    expect(wantsOperator("/web find cheapest iPhone 16", "AURA Lite")).toBe(false);
    expect(wantsOperator("/web find cheapest iPhone 16", "AURA Ultra")).toBe(true);
    expect(operatorLocked("/web find cheapest iPhone 16", "AURA Lite")).toBe(true);
    expect(operatorLocked("/web find cheapest iPhone 16", "AURA Ultra")).toBe(false);
    expect(wantsOperator("what is photosynthesis", "AURA Ultra")).toBe(false);
  });
  it("catches everyday web tasks in any phrasing", () => {
    expect(wantsOperator("log in to my electricity portal and download the bill", "AURA Ultra")).toBe(true);
    expect(wantsOperator("search on wikipedia.org for Vijayawada population", "AURA Ultra")).toBe(true);
    expect(wantsOperator("IRCTC website lo Tirupati trains chudu", "AURA Ultra")).toBe(true);
    expect(wantsOperator("bus ticket book chey Hyderabad to Vizag", "AURA Ultra")).toBe(true);
  });
  it("reads multi-field form fills", () => {
    const a = parseAction('{"action":"fill","fields":[{"index":"2","text":"Deepak"},{"index":5,"text":"d@x.in"}]}');
    expect(a.fields).toEqual([{ index: 2, text: "Deepak" }, { index: 5, text: "d@x.in" }]);
    expect(parseAction('{"action":"fill","fields":[{"i":1,"value":"x"}]}').fields).toEqual([{ index: 1, text: "x" }]);
    expect(parseAction('{"action":"fill","fields":{"fields":[{"index":8,"text":"student"}]}}').fields).toEqual([{ index: 8, text: "student" }]);
    expect(parseAction('{"action":"fill","fields":{"8":"student"}}').fields).toEqual([{ index: 8, text: "student" }]);
    expect(parseAction("sorry").invalid).toBe(true);
  });
  it("ends the loop on unreadable planner output", () => {
    expect(parseAction("sorry").action).toBe("done");
    expect(parseAction('{"action":"click","index":"3"}').index).toBe(3);
  });
});

describe("result cards", () => {
  it("turns a bare comparison JSON line into a card", () => {
    const out = fenceWidgets('Amazon is cheaper.\n{"type":"kpi","items":[{"label":"Amazon","value":"₹59,999"}]}\nSources: x');
    expect(out).toContain("```aura-ui\n{\"type\":\"kpi\"");
  });
  it("renders a card even when the model fences it as json", () => {
    const out = fenceWidgets('Done.\n```json\n{\n  "type": "brief", "title": "x"\n}\n```\nSources: [notes](#)');
    expect(out).toContain('```aura-ui\n{\n  "type": "brief"');
    expect(out).not.toContain("(#)");
  });
});
