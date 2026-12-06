import { describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ stream: vi.fn() }));
vi.mock("./auraFleet.server", () => ({ fleetStream: mocks.stream }));
import { parseAppBrief, planAppBuild } from "./appBuild.server";
import { checkCode } from "./auraCognition.server";
const brief = { name: "Expense ledger", screens: ["Ledger", "Edit expense"], workflows: ["Add 125 then delete it"], state: ["expenses"], tests: ["Add 125 and 75; total is 200"] };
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
});