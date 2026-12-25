import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuraMaxApprovalQueue } from "./AuraMaxApprovalQueue";
import type { Handoff } from "@/lib/maxEmployees";

const mocks = vi.hoisted(() => ({ history: vi.fn(), fetch: vi.fn(), toast: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({ select: () => ({ eq: mocks.history }) }) } }));
vi.mock("@/lib/authHeaders", () => ({ authHeaders: async () => ({}) }));
vi.mock("sonner", () => ({ toast: { success: mocks.toast } }));
vi.mock("./MaxWebRun", () => ({ MaxWebRun: ({ goal }: { goal: string }) => <div>{goal}</div> }));
const email = (to = "owner@example.com"): Handoff => ({ kind: "email", to, subject: "తెలుగు సమీక్ష", body: "Review this draft" });
const success = () => Response.json({ text: "Done" });
const missing = () => Response.json({ error: "Not connected", canFallback: true }, { status: 502 });
const approve = () => screen.getByRole("button", { name: /^Approve & send$/ });
async function ready() { await waitFor(() => expect(approve()).toBeEnabled()); }
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((r) => { resolve = r; }); return { resolve, promise }; }
beforeEach(() => { mocks.history.mockReset().mockResolvedValue({ data: [], error: null }); mocks.fetch.mockReset(); mocks.toast.mockReset(); vi.stubGlobal("fetch", mocks.fetch); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("MAX adversarial approval flow", () => {
  it("requires confirmed history before sending and treats history outages as unavailable", async () => {
    mocks.history.mockResolvedValue({ data: null, error: new Error("offline") });
    render(<AuraMaxApprovalQueue actions={[email()]} taskId="task" />);
    expect(approve()).toBeDisabled();
    expect(await screen.findByRole("alert")).toHaveTextContent("Sending is paused");
    fireEvent.click(approve());
    expect(mocks.fetch).not.toHaveBeenCalled();
    mocks.history.mockResolvedValue({ data: [], error: null });
    fireEvent.click(screen.getByRole("button", { name: "Retry email history" }));
    await ready();
  });
  it("keeps edits and skipped decisions through equivalent parent refreshes", async () => {
    const view = render(<AuraMaxApprovalQueue actions={[email(), { kind: "decide", text: "Review budget" }]} taskId="task" />);
    await ready();
    fireEvent.change(screen.getByLabelText("Email to owner@example.com"), { target: { value: "సవరించిన డ్రాఫ్ట్" } });
    fireEvent.click(screen.getByRole("button", { name: "Mark decided" }));
    view.rerender(<AuraMaxApprovalQueue actions={[email(), { kind: "decide", text: "Review budget" }]} taskId="task" />);
    expect(screen.getByLabelText("Email to owner@example.com")).toHaveValue("సవరించిన డ్రాఫ్ట్");
    expect(screen.getByText("Marked as decided")).toBeInTheDocument();
    expect(mocks.history).toHaveBeenCalledOnce();
  });
  it("does not reset a successful send on refresh or send it twice", async () => {
    mocks.fetch.mockResolvedValue(success());
    const view = render(<AuraMaxApprovalQueue actions={[email()]} taskId="task" />);
    await ready(); fireEvent.click(approve());
    expect(await screen.findByText("Sent to owner@example.com")).toBeInTheDocument();
    view.rerender(<AuraMaxApprovalQueue actions={[email()]} taskId="task" />);
    expect(screen.queryByRole("button", { name: /^Approve & send$/ })).not.toBeInTheDocument();
    expect(mocks.fetch).toHaveBeenCalledOnce();
  });
  it("locks double taps and parallel bulk/individual sends synchronously", async () => {
    const response = deferred<Response>(); mocks.fetch.mockReturnValueOnce(response.promise).mockResolvedValueOnce(success());
    render(<AuraMaxApprovalQueue actions={[email(), email("second@example.com")]} taskId="task" />);
    const bulk = screen.getByRole("button", { name: "Approve & send all 2 emails" });
    await waitFor(() => expect(bulk).toBeEnabled());
    fireEvent.click(bulk); fireEvent.click(bulk);
    expect(screen.getByRole("button", { name: /^Approve & send$/ })).toBeDisabled();
    expect(screen.getByLabelText("Email to second@example.com")).toBeDisabled();
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledOnce());
    await act(async () => response.resolve(success()));
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Sent to second@example.com")).toBeInTheDocument();
    expect(screen.getByText("Sent to owner@example.com")).toBeInTheDocument();
  });
  it.each(["rejection", "malformed JSON", "empty success", "provider error"])("does not fallback or retry after ambiguous %s", async (failure) => {
    if (failure === "rejection") mocks.fetch.mockRejectedValue(new Error("disconnected"));
    else if (failure === "malformed JSON") mocks.fetch.mockResolvedValue(new Response("broken"));
    else if (failure === "empty success") mocks.fetch.mockResolvedValue(Response.json({}));
    else mocks.fetch.mockResolvedValue(Response.json({ error: "Timeout" }, { status: 502 }));
    render(<AuraMaxApprovalQueue actions={[email()]} taskId="task" />);
    await ready(); fireEvent.click(approve());
    expect(await screen.findByRole("alert")).toHaveTextContent(/confirm/);
    expect(mocks.fetch).toHaveBeenCalledOnce();
    expect(mocks.toast).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /^Approve & send$/ })).not.toBeInTheDocument();
  });
  it("uses fallback only when the server confirms a missing Gmail connection", async () => {
    mocks.fetch.mockResolvedValueOnce(missing()).mockResolvedValueOnce(success());
    render(<AuraMaxApprovalQueue actions={[email()]} taskId="task" />);
    await ready(); fireEvent.click(approve());
    expect(await screen.findByText("Done")).toBeInTheDocument();
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(mocks.fetch.mock.calls[1]?.[1].body)).toMatchObject({ action: "mail_send", id: "task", to: "owner@example.com" });
  });
  it("stops a bulk approval at the first uncertain result instead of sending the rest", async () => {
    mocks.fetch.mockRejectedValue(new Error("lost response"));
    render(<AuraMaxApprovalQueue actions={[email(), email("second@example.com"), email("third@example.com")]} taskId="task" />);
    const bulk = screen.getByRole("button", { name: "Approve & send all 3 emails" });
    await waitFor(() => expect(bulk).toBeEnabled()); fireEvent.click(bulk);
    expect(await screen.findByRole("alert")).toHaveTextContent("connection ended");
    expect(mocks.fetch).toHaveBeenCalledOnce();
    expect(screen.getByLabelText("Email to second@example.com")).toBeEnabled();
  });
  it("ignores a late send response when the displayed task has changed", async () => {
    const response = deferred<Response>(); mocks.fetch.mockReturnValue(response.promise);
    const view = render(<AuraMaxApprovalQueue actions={[email()]} taskId="old-task" />);
    await ready(); fireEvent.click(approve());
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledOnce());
    view.rerender(<AuraMaxApprovalQueue actions={[email("new@example.com")]} taskId="new-task" />);
    await ready(); await act(async () => response.resolve(success()));
    expect(screen.getByLabelText("Email to new@example.com")).toBeEnabled();
    expect(mocks.toast).not.toHaveBeenCalled();
    expect(screen.queryByText("Sent to owner@example.com")).not.toBeInTheDocument();
  });
  it("ignores late history from another task and matches sent addresses case-insensitively", async () => {
    const old = deferred<{ data: { to_addr: string }[]; error: null }>();
    mocks.history.mockReturnValueOnce(old.promise).mockResolvedValueOnce({ data: [{ to_addr: " NEW@EXAMPLE.COM " }], error: null });
    const view = render(<AuraMaxApprovalQueue actions={[email()]} taskId="old-task" />);
    view.rerender(<AuraMaxApprovalQueue actions={[email("new@example.com")]} taskId="new-task" />);
    expect(await screen.findByText("Email already recorded. Check your mailbox; MAX won't resend it.")).toBeInTheDocument();
    await act(async () => old.resolve({ data: [], error: null }));
    expect(screen.getByText("Email already recorded. Check your mailbox; MAX won't resend it.")).toBeInTheDocument();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("records a Gmail draft as a draft, never as a sent email", async () => {
    mocks.fetch.mockResolvedValue(success());
    render(<AuraMaxApprovalQueue actions={[email()]} taskId="task" />);
    await ready(); fireEvent.click(screen.getByRole("button", { name: "Save as draft" }));
    expect(await screen.findByText("Draft saved in Gmail")).toBeInTheDocument();
    expect(screen.queryByText("Sent to owner@example.com")).not.toBeInTheDocument();
  });
  it("does not query email history for pure research decisions or an empty queue", () => {
    const view = render(<AuraMaxApprovalQueue actions={[{ kind: "decide", text: "Choose next step" }]} taskId="task" />);
    fireEvent.click(screen.getByRole("button", { name: "Mark decided" }));
    view.rerender(<AuraMaxApprovalQueue actions={[]} taskId="task" />);
    expect(mocks.history).not.toHaveBeenCalled(); expect(mocks.fetch).not.toHaveBeenCalled();
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });
});