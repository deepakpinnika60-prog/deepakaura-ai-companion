import { describe, expect, it } from "vitest";
import { appStateKey, validAppState, appFromAnswer } from "./auraApps";
describe("private prompt-built app state", () => {
  it("keeps two owners of the same app in separate device storage", () => {
    expect(appStateKey("owner-a", "app-1")).not.toBe(appStateKey("owner-b", "app-1"));
  });
  it("keeps two apps of one owner separate", () => {
    expect(appStateKey("owner-a", "app-1")).not.toBe(appStateKey("owner-a", "app-2"));
  });
  it("accepts the string values localStorage writes", () => {
    expect(validAppState({ tasks: '[{"title":"Buy milk"}]', theme: "dark" })).toBe(true);
  });
  it("rejects objects sent in place of storage strings", () => {
    expect(validAppState({ tasks: { private: true } })).toBe(false);
  });
  it("rejects oversized messages instead of filling host storage", () => {
    expect(validAppState({ data: "a".repeat(1024 * 1024) })).toBe(false);
  });
  it("rejects prose-only app generation without replacing an existing app", () => {
    expect(() => appFromAnswer("Use a button and keep a counter.")).toThrow();
  });
});
