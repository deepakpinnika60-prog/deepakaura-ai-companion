import { describe, expect, it } from "vitest";
import { parseAppTests,appTextMatches } from "./appEvaluation";
import { APP_SANDBOX, appDocument } from "./auraApps";

describe("bounded app acceptance tests", () => {
  it("allows local form handlers without network submissions or parent/session access", () => {
    expect(APP_SANDBOX.split(" ")).toEqual(["allow-scripts", "allow-forms"]);
    expect(appDocument("<html><body></body></html>", {}, "test")).toContain("form-action 'none'");
  });
  it("rejects actions without an observable expected result", () => {
    expect(parseAppTests([{ name: "Click", steps: [{ action: "click", selector: "#add" }] }])).toBeNull();
  });
  it("cannot accept arbitrary JavaScript or interaction steps as reload assertions", () => {
    expect(parseAppTests([{ name: "Unsafe", steps: [{ action: "eval", value: "fetch('/')" }] }])).toBeNull();
    expect(parseAppTests([{ name: "Reload", steps: [{ action: "count", selector: ".row", value: 1 }], reload: [{ action: "click", selector: "#add" }] }])).toBeNull();
  });
  it("supports unrelated domains and exact expected values, not a fixed sample prompt", () => {
    const result = parseAppTests([
      { name: "Ledger total", steps: [{ action: "fill", selector: "#amount", value: "125" }, { action: "text", selector: "#total", value: "125" }] },
      { name: "Game reset", steps: [{ action: "click", selector: "#restart" }, { action: "text", selector: "#score", value: "0" }] },
      { name: "Saved booking", steps: [{ action: "cloud", key: "booking", value: { seats: 2 } }], reload: [{ action: "cloud", key: "booking", value: { seats: 2 } }] },
    ]);
    expect(result).toHaveLength(3);
    expect(result?.[2]?.reload[0]).toEqual({ action: "cloud", key: "booking", value: { seats: 2 } });
  });
  it("rejects unbounded interaction loops", () => {
    expect(parseAppTests([{ name: "Too many", steps: Array.from({ length: 21 }, () => ({ action: "count", selector: "body", value: 1 })) }])).toBeNull();
  });
  it("supports meaningful empty states across games, cleared forms and reset views",()=>{
    const parsed=parseAppTests([{name:"Reset clears state",steps:[{action:"click",selector:"#reset"},{action:"text",selector:"#result",value:""}],reload:[]}]);
    expect(parsed).toHaveLength(1);
    expect(appTextMatches("","")).toBe(true);expect(appTextMatches(" \n","")).toBe(true);
    expect(appTextMatches("X","")).toBe(false);expect(appTextMatches(null,"")).toBe(false);
    expect(appTextMatches("Error: invalid amount","invalid amount")).toBe(true);
  });
});