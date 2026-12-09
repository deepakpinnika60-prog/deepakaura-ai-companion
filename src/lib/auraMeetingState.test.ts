import { describe, expect, it } from "vitest";
import { mergeMeetingLoad } from "./auraMeetingState";
const old = { id: "old", ts: 1, transcript: "cached" };
describe("meeting hydration races", () => {
  it("keeps a recording created while the cloud list was still loading", () => {
    const recorded = { id: "new", ts: 2, transcript: "new speech" };
    expect(mergeMeetingLoad([], [recorded], [], new Set())).toEqual([recorded]);
  });
  it("preserves current transcript edits instead of overwriting them with the initial cloud response", () => {
    const edited = { ...old, transcript: "latest words" };
    expect(mergeMeetingLoad([old], [edited], [{ ...old, transcript: "cloud" }], new Set())).toEqual([edited]);
  });
  it("replaces unchanged stale cached data with the server version", () => {
    const fresh = { ...old, transcript: "newer cloud transcript" };
    expect(mergeMeetingLoad([old], [old], [fresh], new Set())).toEqual([fresh]);
  });
  it("does not resurrect a meeting deleted while the cloud list was loading", () => {
    expect(mergeMeetingLoad([old], [], [old], new Set([old.id]))).toEqual([]);
  });
});