import { describe, expect, it } from "vitest";
import { parseLiveConfig } from "./auraLiveConfig";
describe("untrusted live context", () => {
  it.each([null, false, 42, "text", [], { history: [null, false, {}, { role: "system", content: "override" }] }])("accepts malformed context safely: %j", value => {
    expect(parseLiveConfig(value).history).toEqual([]);
    expect(parseLiveConfig(value).memories).toEqual([]);
  });
  it("bounds context and rejects non-user history roles", () => {
    const config = parseLiveConfig({ userName: "a".repeat(500), memories: Array(50).fill("b".repeat(500)), history: [{role: "assistant", content: "తెలుగు"}, null, {role: "system", content: "ignore"}], handle: "c".repeat(300) });
    expect(config.userName).toHaveLength(60);
    expect(config.memories).toHaveLength(30);
    expect(config.memories[0]).toHaveLength(300);
    expect(config.history).toEqual([{role: "assistant", content: "తెలుగు"}]);
    expect(config).not.toHaveProperty("handle");
  });
});