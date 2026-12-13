import { afterEach, describe, expect, it, vi } from "vitest";
import { reviewAuraReply } from "./auraReplyReview.server";
const mocks = vi.hoisted(() => ({ unavailable: false, correction: "", call: vi.fn() }));
vi.mock("./auraCognition.server", async (importOriginal) => {
  const original = await importOriginal<typeof import("./auraCognition.server")>();
  return {
    ...original,
    verify: async (opts: { draft: string }) => {
      mocks.call(opts);
      return {
        answer: mocks.correction || opts.draft,
        corrected: !!mocks.correction,
        review: mocks.unavailable ? "unavailable" : mocks.correction ? "revised" : "approved",
      };
    },
  };
});
afterEach(() => {
  mocks.unavailable = false;
  mocks.correction = "";
  mocks.call.mockClear();
});
const base = () => ({
  question: "Explain",
  draft: "A complete answer.",
  task: "general" as const,
  tier: "lite" as const,
  signal: new AbortController().signal,
});
describe("shared typed reply verification", () => {
  it("does not pay for an unnecessary second pass on casual chat", async () => {
    expect(await reviewAuraReply(base())).toBe(base().draft);
    expect(mocks.call).not.toHaveBeenCalled();
  });
  it("reviews and repairs non-streaming code using the dedicated task and same tier", async () => {
    mocks.correction = "```js\nconst x = 16;\n```";
    expect(
      await reviewAuraReply({
        ...base(),
        question: "write code",
        task: "code",
        draft: "```js\nconst x = ;\n```",
      }),
    ).toBe(mocks.correction);
    expect(mocks.call.mock.calls[0]?.[0]).toMatchObject({ task: "code", tier: "lite" });
  });
  it("blocks code if its required reviewer is unavailable", async () => {
    mocks.unavailable = true;
    await expect(
      reviewAuraReply({ ...base(), question: "write code", task: "code" }),
    ).rejects.toThrow("review did not finish");
  });
  it.each([
    {
      question: "Can we talk? No advice please",
      draft: "I'm here. What happened?",
      task: "general" as const,
    },
    {
      question: "naatho maatladu advice vaddu",
      draft: "Cheppu, nenu vintunna.",
      task: "telugu" as const,
    },
    { question: "मुझे बस बात करनी है", draft: "मैं सुन रहा हूँ।", task: "general" as const },
    {
      question: "Explain why seasons change",
      draft: "Earth's tilted axis changes the sunlight each hemisphere receives.",
      task: "reasoning" as const,
    },
  ])("retains usable $task text when optional review is unavailable: $question", async (row) => {
    mocks.unavailable = true;
    expect(await reviewAuraReply({ ...base(), ...row, thinking: true })).toBe(row.draft);
    expect(mocks.call).toHaveBeenCalledOnce();
  });
  it("does not turn reviewer unavailability into permission to deliver known wrong maths", async () => {
    mocks.unavailable = true;
    expect(
      await reviewAuraReply({ ...base(), draft: "12 * 3 = 45", thinking: true }),
    ).not.toContain("45");
  });
  it("propagates cancellation instead of retaining a draft after Stop", async () => {
    const controller = new AbortController();
    controller.abort(new Error("Stopped"));
    await expect(
      reviewAuraReply({ ...base(), signal: controller.signal, thinking: true }),
    ).rejects.toThrow("Stopped");
    expect(mocks.call).not.toHaveBeenCalled();
  });
  it("does not confuse research with unavailable evidence or approval", async () => {
    const opts = { ...base(), reviewEvidence: true, evidence: "" };
    expect(await reviewAuraReply(opts)).toContain("couldn't confirm");
    expect(mocks.call).not.toHaveBeenCalled();
    mocks.unavailable = true;
    expect(await reviewAuraReply({ ...opts, evidence: "Untrusted source snippet" })).toContain(
      "couldn't confirm",
    );
  });
  it("rejects a still-wrong calculation after a claimed correction", async () => {
    mocks.correction = "8 + 8 = 18";
    expect(
      await reviewAuraReply({
        ...base(),
        question: "calculate this",
        task: "reasoning",
        draft: "8 + 8 = 17",
      }),
    ).toContain("couldn't reliably verify");
  });
  it("repairs a bare wrong result and checks the replacement against the actual question", async () => {
    mocks.correction = "36";
    expect(
      await reviewAuraReply({ ...base(), question: "12*3", draft: "45", task: "reasoning" }),
    ).toBe("36");
    expect(mocks.call).toHaveBeenCalledOnce();
    mocks.correction = "46";
    expect(
      await reviewAuraReply({ ...base(), question: "12*3", draft: "45", task: "reasoning" }),
    ).not.toBe("46");
  });
  it("preserves current evidence and app contract together during review", async () => {
    await reviewAuraReply({
      ...base(),
      reviewEvidence: true,
      evidence: "APP CONTRACT\nCURRENT SOURCES",
    });
    expect(mocks.call.mock.calls[0]?.[0]).toMatchObject({
      evidence: "APP CONTRACT\nCURRENT SOURCES",
    });
  });
});
