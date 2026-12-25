import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmployeeDesk } from "./MaxEmployees";
import type { MaxEmployeeSetup } from "@/lib/auraMaxWorkspace";
afterEach(cleanup);
const setup: MaxEmployeeSetup = { kind: "employee", id: "setup-a", employeeId: "ecommerce", created_at: "today", config: { business: "Neuron", systems: "", limit: "", rules: "తెలుగు", autopilot: false }};
describe("MAX private employee preferences", () => {
  it("does not save for an unsigned or incomplete workspace", () => {
    const save = vi.fn();
    render(<EmployeeDesk setups={[]} canSave={false} onSave={save} onStart={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Business or account name"), {target: {value: "Neuron"}});
    expect(screen.getByRole("button", {name: "Save employee preferences"})).toBeDisabled();
    expect(save).not.toHaveBeenCalled();
  });
  it("loads the stored setup and updates its record instead of writing device storage", async () => {
    const save = vi.fn(async () => true);
    const storage = vi.spyOn(Storage.prototype, "setItem");
    render(<EmployeeDesk setups={[setup]} canSave onSave={save} onStart={vi.fn()} />);
    expect(screen.getByLabelText("Business or account name")).toHaveValue("Neuron");
    fireEvent.change(screen.getByLabelText("House rules"), {target: {value: "తెలుగు + sources"}});
    fireEvent.click(screen.getByRole("button", {name: "Save employee preferences"}));
    await waitFor(() => expect(save).toHaveBeenCalledWith({kind: "employee", employeeId: "ecommerce", config: {...setup.config, rules: "తెలుగు + sources"}}, "setup-a"));
    expect(storage).not.toHaveBeenCalled(); storage.mockRestore();
  });
  it("retains the editable draft when the write fails", async () => {
    const save = vi.fn(async () => false);
    render(<EmployeeDesk setups={[]} canSave onSave={save} onStart={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Business or account name"), {target: {value: "Pinnika"}});
    fireEvent.click(screen.getByRole("button", {name: "Save employee preferences"}));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.getByRole("button", {name: "Save employee preferences"})).toBeEnabled());
    expect(screen.getByLabelText("Business or account name")).toHaveValue("Pinnika");
  });
  it("does not let late typing or employee switching race an in-flight save", async () => {
    let finish!: (ok: boolean) => void;
    const save = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
    render(<EmployeeDesk setups={[]} canSave onSave={save} onStart={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Business or account name"), {target: {value: "Neuron"}});
    fireEvent.click(screen.getByRole("button", {name: "Save employee preferences"}));
    expect(screen.getByLabelText("Business or account name")).toBeDisabled();
    expect(screen.getAllByRole("option").every((el) => (el as HTMLButtonElement).disabled)).toBe(true);
    finish(true);
    await waitFor(() => expect(screen.getByLabelText("Business or account name")).toBeEnabled());
  });
});
