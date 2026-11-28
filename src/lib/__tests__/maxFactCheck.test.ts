import { describe, expect, it } from "vitest";
import { factCheck, figures, type MaxStep } from "@/lib/maxCore";

const step = (role: MaxStep["role"], output: string, id = role): MaxStep => ({ id, role, title: role, brief: "", status: "done", attempts: 1, output });

describe("MAX fact check", () => {
  it("picks prices and percentages but skips years and tiny numbers", () => {
    expect(figures("In 2026 the ₹79,900 phone got 12% off, 3 colours, 128 GB")).toEqual(["₹79,900", "12%", "128"]);
  });

  it("counts a figure stated by two different sites as confirmed", () => {
    const plan = [step("researcher", "### Read from A (https://www.cashify.in/x)\nPrice is ₹79,900 now.\n\nSearch highlights:\n- B: iPhone at Rs 79900 (https://gadgets360.com/y)")];
    expect(factCheck("iPhone 16 costs ₹79,900.", plan)).toMatchObject({ total: 1, confirmed: 1, single: 0, missing: [] });
  });

  it("marks a figure from only one site as single-source", () => {
    const plan = [step("researcher", "### Read from A (https://cashify.in/x)\nGalaxy S25 is ₹74,999.")];
    expect(factCheck("Galaxy S25 costs ₹74,999.", plan)).toMatchObject({ confirmed: 0, single: 1 });
  });

  it("treats ₹55k and Rs 55,000 as the same figure", () => {
    const plan = [step("researcher", "### Read from A (https://cashify.in/x)\nNow Rs 55,000.")];
    expect(factCheck("It is in the ₹55k range.", plan)).toMatchObject({ single: 1, missing: [] });
  });

  it("flags a figure no source contains", () => {
    const plan = [step("researcher", "### Read from A (https://cashify.in/x)\nGalaxy S25 is ₹74,999.")];
    expect(factCheck("Galaxy S25 costs ₹69,999.", plan).missing).toEqual(["₹69,999"]);
  });

  it("counts numbers the cloud computer calculated as calculated, not missing", () => {
    const plan = [step("coder", "Printed results:\nTotal savings 42,600")];
    expect(factCheck("You save ₹42,600 over 5 years.", plan)).toMatchObject({ computed: 1, missing: [] });
  });
});
