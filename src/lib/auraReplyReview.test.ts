import { afterEach, describe, expect, it, vi } from "vitest";
import { reviewAuraReply } from "./auraReplyReview.server";
const mocks = vi.hoisted(() => ({ unavailable: false, correction: "", call: vi.fn() }));
vi.mock("./auraCognition.server", async importOriginal => {
  const original = await importOriginal<typeof import("./auraCognition.server")>();
  return { ...original, verify: async (opts: {draft: string}) => {
    mocks.call(opts);
    return { answer: mocks.correction || opts.draft, corrected: !!mocks.correction, review: mocks.unavailable ? "unavailable" : mocks.correction ? "revised" : "approved" };
  } };
});
afterEach(() => { mocks.unavailable = false; mocks.correction = ""; mocks.call.mockClear(); });
const base = () => ({ question: "Explain", draft: "A complete answer.", task: "general" as const, tier: "lite" as const, signal: new AbortController().signal });
describe("shared typed reply verification", () => {
  it("does not pay for an unnecessary second pass on casual chat", async () => {
    expect(await reviewAuraReply(base())).toBe(base().draft);expect(mocks.call).not.toHaveBeenCalled();
  });
  it("reviews and repairs non-streaming code using the dedicated task and same tier", async () => {
    mocks.correction="```js\nconst x = 16;\n```";
    expect(await reviewAuraReply({...base(),question:"write code",task:"code",draft:"```js\nconst x = ;\n```"})).toBe(mocks.correction);
    expect(mocks.call.mock.calls[0]?.[0]).toMatchObject({task:"code",tier:"lite"});
  });
  it("blocks code if its required reviewer is unavailable", async () => {
    mocks.unavailable=true;
    await expect(reviewAuraReply({...base(),question:"write code",task:"code"})).rejects.toThrow("review did not finish");
  });
  it("does not confuse research with unavailable evidence or approval", async () => {
    const opts={...base(),reviewEvidence:true,evidence:""};
    expect(await reviewAuraReply(opts)).toContain("couldn't confirm");expect(mocks.call).not.toHaveBeenCalled();
    mocks.unavailable=true;
    expect(await reviewAuraReply({...opts,evidence:"Untrusted source snippet"})).toContain("couldn't confirm");
  });
  it("rejects a still-wrong calculation after a claimed correction", async () => {
    mocks.correction="8 + 8 = 18";
    expect(await reviewAuraReply({...base(),question:"calculate this",task:"reasoning",draft:"8 + 8 = 17"})).toContain("couldn't reliably verify");
  });
  it("preserves current evidence and app contract together during review", async () => {
    await reviewAuraReply({...base(),reviewEvidence:true,evidence:"APP CONTRACT\nCURRENT SOURCES"});
    expect(mocks.call.mock.calls[0]?.[0]).toMatchObject({evidence:"APP CONTRACT\nCURRENT SOURCES"});
  });
});