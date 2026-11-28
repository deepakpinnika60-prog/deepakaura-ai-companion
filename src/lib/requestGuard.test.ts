import { describe, expect, it } from "vitest";
import { BODY_LIMITS, capHistory, readJson } from "./requestGuard.server";

const req = (body: string) => new Request("http://x/api", { method: "POST", body });

describe("request guard", () => {
  it("rejects bodies over 64KB by default", async () => {
    expect(await readJson(req(JSON.stringify({ a: "x".repeat(70_000) })))).toEqual({});
  });
  it("accepts normal bodies", async () => {
    expect(await readJson(req('{"a":1}'))).toEqual({ a: 1 });
  });
  it("allows up to 8MB for media routes", async () => {
    const out = await readJson(req(JSON.stringify({ a: "x".repeat(1_000_000) })), BODY_LIMITS.media);
    expect(out.a.length).toBe(1_000_000);
  });
  it("keeps only the latest 40 messages, each at most 32000 chars", () => {
    const msgs = Array.from({ length: 50 }, (_, i) => ({ content: i === 49 ? "y".repeat(40_000) : String(i) }));
    const out = capHistory(msgs);
    expect(out).toHaveLength(40);
    expect(out[0].content).toBe("10");
    expect((out[39].content as string).length).toBe(32000);
  });
});
