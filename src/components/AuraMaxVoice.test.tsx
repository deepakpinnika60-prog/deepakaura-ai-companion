import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({
  start: vi.fn(async () => {}),
  close: vi.fn(),
  mic: vi.fn(),
  speaker: vi.fn(),
  interrupt: vi.fn(),
  construct: vi.fn(),
  config: null as unknown,
  callback: null as null | { onState: (s: string) => void; onUserText: (s: string) => void },
}));
vi.mock("@/lib/auraLive", () => ({
  AuraLiveSession: class {
    constructor(config: () => unknown, callback: typeof fake.callback) {
      fake.construct();
      fake.config = config();
      fake.callback = callback;
    }
    start = fake.start;
    close = fake.close;
    setMic = fake.mic;
    setSpeaker = fake.speaker;
    interrupt = fake.interrupt;
  },
}));
import { AuraMaxVoice } from "./AuraMaxVoice";
afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  fake.config = null;
  fake.callback = null;
});
describe("MAX voice consent and lifecycle", () => {
  it("does not request microphone or quota just by opening; unsigned users cannot start", () => {
    render(<AuraMaxVoice open signedIn={false} onClose={() => {}} onUse={() => {}} />);
    expect(screen.getByRole("button", { name: "Start voice" })).toBeDisabled();
    expect(fake.construct).not.toHaveBeenCalled();
  });
  it("starts only from a tap, stops on End, and requires reviewed handoff", async () => {
    const onUse = vi.fn();
    render(<AuraMaxVoice open signedIn onClose={() => {}} onUse={onUse} />);
    fireEvent.click(screen.getByRole("button", { name: "Start voice" }));
    await waitFor(() => expect(fake.start).toHaveBeenCalledOnce());
    expect(fake.config).toEqual({ surface: "max" });
    fireEvent.change(screen.getByLabelText("MAX voice task draft"), {
      target: { value: "Research my project" },
    });
    expect(screen.getByRole("button", { name: "Use in task composer" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Mute MAX microphone" }));
    expect(fake.mic).toHaveBeenCalledWith(false);
    fireEvent.click(screen.getByRole("button", { name: "End voice" }));
    expect(fake.close).toHaveBeenCalled();
    expect(onUse).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Use in task composer" }));
    expect(onUse).toHaveBeenCalledWith("Research my project");
  });
  it("closes a started call on unmount", async () => {
    const view = render(<AuraMaxVoice open signedIn onClose={() => {}} onUse={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Start voice" }));
    await waitFor(() => expect(fake.start).toHaveBeenCalledOnce());
    view.unmount();
    expect(fake.close).toHaveBeenCalled();
  });
  it("keeps End available during startup and ignores late state updates", async () => {
    let release!: () => void;
    fake.start.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    render(<AuraMaxVoice open signedIn onClose={() => {}} onUse={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Start voice" }));
    await waitFor(() => expect(fake.start).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole("button", { name: "End voice" }));
    expect(fake.close).toHaveBeenCalled();
    fake.callback?.onState("speaking");
    release();
    expect(screen.getByRole("button", { name: "Start voice" })).toBeEnabled();
  });
});
