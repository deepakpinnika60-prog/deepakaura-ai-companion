import { describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ stream: vi.fn() }));
vi.mock("./auraFleet.server", () => ({ fleetStream: mocks.stream }));
import { parseAppBrief, planAppBuild } from "./appBuild.server";
import { checkCode } from "./auraCognition.server";
const brief = { name: "Expense ledger", screens: ["Ledger", "Edit expense"], workflows: ["Add 125 then delete it"], state: ["expenses"], tests: ["Add 125 and 75; total is 200"], scenarios: [{ name: "Add expense", steps: [{ action: "fill", selector: "#amount", value: "125" }, { action: "click", selector: "#add" }, { action: "text", selector: "#total", value: "125" }], reload: [], offline: false }] };
describe("app planning handoff", () => {
  it("rejects native confirmation calls which cannot work in the isolated runner", () => {
    expect(checkCode('```html app.html\n<html><script>if(confirm("Delete?")) remove();</script></html>\n```')).toContain("Native alert/confirm/prompt dialogs are blocked in the app sandbox. Use an accessible in-app dialog instead.");
    expect(checkCode('```html app.html\n<html><script>const text = "confirm( is just text";</script></html>\n```')).toEqual([]);
  });
  it("rejects incomplete plans rather than pretending planning succeeded", () => {
    expect(parseAppBrief('{"name":"App"}')).toBeNull();
    expect(parseAppBrief("VERIFIED")).toBeNull();
    expect(parseAppBrief(JSON.stringify(brief))).toEqual(brief);
  });
  it("plans through the requested tier's coding route with concrete expected results", async () => {
    mocks.stream.mockImplementation(async function* () { yield JSON.stringify(brief); });
    expect(await planAppBuild({ question: "build an expense app", tier: "lite", signal: new AbortController().signal })).toEqual(brief);
    expect(mocks.stream.mock.calls.at(-1)?.[0]).toMatchObject({ task: "code", tier: "lite" });
  });
  it("asks for the plan again when the first attempt is cut off, and gives up after the second", async () => {
    let call = 0;
    mocks.stream.mockImplementation(async function* () { if (++call === 1) throw new Error("Response interrupted. Please retry; the partial answer is incomplete."); yield JSON.stringify(brief); });
    expect(await planAppBuild({ question: "build a ledger", tier: "lite", signal: new AbortController().signal })).toEqual(brief);
    expect(call).toBe(2);
    mocks.stream.mockImplementation(async function* () { throw new Error("Response interrupted."); });
    await expect(planAppBuild({ question: "build a ledger", tier: "lite", signal: new AbortController().signal })).rejects.toThrow("Response interrupted");
  });
  it("refuses a plan without executable results instead of saving an untested app", async () => {
    mocks.stream.mockImplementation(async function* () { yield JSON.stringify({ ...brief, scenarios: [] }); });
    await expect(planAppBuild({ question: "build a ledger", tier: "lite", signal: new AbortController().signal })).rejects.toThrow("executable workflow checks");
  });
  it("repairs malformed planner output once with actual schema feedback", async () => {
    let call = 0;
    mocks.stream.mockImplementation(async function* () { yield ++call === 1 ? JSON.stringify({ ...brief, screens: [{ title: "Ledger" }] }) : JSON.stringify(brief); });
    const start = mocks.stream.mock.calls.length;
    expect(await planAppBuild({ question: "build a ledger", tier: "lite", signal: new AbortController().signal })).toEqual(brief);
    expect(mocks.stream.mock.calls.length - start).toBe(2);
    expect(mocks.stream.mock.calls.at(-1)?.[0].jsonOutput).toBe(true);
    expect(mocks.stream.mock.calls.at(-1)?.[0].messages.at(-1).content).toContain("screens.0");
  });
});