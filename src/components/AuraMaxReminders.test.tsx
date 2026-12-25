import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuraMaxReminders } from "./AuraMaxReminders";
afterEach(cleanup);
describe("MAX reminder edits", () => {
  it("does not allow unsigned saves", () => {
    const save = vi.fn();
    render(<AuraMaxReminders reminders={[]} signedIn={false} onSave={save} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "New reminder" }));
    fireEvent.change(screen.getByLabelText("Reminder title"), { target: { value: "Review" } });
    fireEvent.change(screen.getByLabelText("Reminder date and time"), {
      target: { value: "2099-01-01T12:00" },
    });
    expect(screen.getByRole("button", { name: "Save reminder" })).toBeDisabled();
    expect(save).not.toHaveBeenCalled();
  });
  it("keeps a failed save editable instead of pretending it is saved", async () => {
    const save = vi.fn(async () => false);
    render(<AuraMaxReminders reminders={[]} signedIn onSave={save} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "New reminder" }));
    fireEvent.change(screen.getByLabelText("Reminder title"), {
      target: { value: "తెలుగు సమీక్ష" },
    });
    fireEvent.change(screen.getByLabelText("Reminder date and time"), {
      target: { value: "2099-01-01T12:00" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save reminder" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(await screen.findByRole("alert")).toHaveTextContent("not saved");
    expect(screen.getByLabelText("Reminder title")).toHaveValue("తెలుగు సమీక్ష");
  });
  it("saves a future reminder only after confirmation and closes the editor", async () => {
    const save = vi.fn(async () => true);
    render(<AuraMaxReminders reminders={[]} signedIn onSave={save} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "New reminder" }));
    fireEvent.change(screen.getByLabelText("Reminder title"), {
      target: { value: "Research review" },
    });
    fireEvent.change(screen.getByLabelText("Reminder date and time"), {
      target: { value: "2099-01-01T12:00" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save reminder" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(save).toHaveBeenCalledWith(
      {
        kind: "reminder",
        title: "Research review",
        status: "scheduled",
        dueAt: new Date("2099-01-01T12:00").toISOString(),
      },
      undefined,
    );
  });
  it("completes or cancels the displayed reminder without changing its time", async () => {
    const save = vi.fn(async () => true);
    const reminder = {
      kind: "reminder" as const,
      id: "item-a",
      title: "Review",
      created_at: "today",
      dueAt: "2099-01-01T12:00:00.000Z",
      status: "scheduled" as const,
    };
    render(<AuraMaxReminders reminders={[reminder]} signedIn onSave={save} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Complete reminder Review" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        { kind: "reminder", title: "Review", status: "done", dueAt: reminder.dueAt },
        "item-a",
      ),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Cancel reminder Review" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel reminder Review" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        { kind: "reminder", title: "Review", status: "cancelled", dueAt: reminder.dueAt },
        "item-a",
      ),
    );
  });
});
