import { describe, expect, it, vi } from "vitest";
import type { RequestUser } from "../requestAuth.server";
import {
  workspaceRequest,
  validateWorkspaceLinks,
  saveTaskWorkspace,
} from "../auraMaxWorkspace.server";
import { encodeWorkspace } from "../auraMaxWorkspace";
const uid = "00000000-0000-4000-8000-000000000001";
const item = "00000000-0000-4000-8000-000000000002";
function fixture(response: { data: unknown; error: unknown }) {
  const q: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const k of [
    "select",
    "eq",
    "like",
    "lte",
    "not",
    "or",
    "order",
    "range",
    "limit",
    "update",
    "insert",
    "delete",
    "upsert",
  ]) {
    q[k] = vi.fn(() => q);
  }
  q["maybeSingle"] = vi.fn(async () => response);
  q["single"] = vi.fn(async () => response);
  q["then"] = vi.fn((resolve: (v: unknown) => unknown) => Promise.resolve(response).then(resolve));
  const from = vi.fn((_table: string) => q);
  return {
    user: { userId: uid, email: "", token: "", sb: { from } } as unknown as RequestUser,
    q,
    from,
  };
}
describe("MAX owner-scoped workspace API", () => {
  it("saves employee settings under the verified owner without requiring a new table", async () => {
    const record = { kind: "employee" as const, employeeId: "finance" as const, config: { business: "Neuron", systems: "Sheets", limit: "", rules: "తెలుగు", autopilot: false } };
    const row = { id: item, content: encodeWorkspace(record), created_at: "today" };
    const f = fixture({data: row, error: null});
    const response = await workspaceRequest(f.user, {op: "save", record});
    expect(response.status).toBe(200);
    expect(f.q["insert"]).toHaveBeenCalledWith({user_id: uid, content: row.content});
    expect((await response.json()).record).toMatchObject(record);
  });
  it("cannot convert one employee's settings to another employee", async () => {
    const config = {business: "", systems: "", limit: "", rules: "", autopilot: false};
    const f = fixture({data: {id: item, content: encodeWorkspace({kind: "employee", employeeId: "finance", config}), created_at: "today"}, error: null});
    expect((await workspaceRequest(f.user, {op: "save", id: item, record: {kind: "employee", employeeId: "travel", config}})).status).toBe(400);
    expect(f.q["update"]).not.toHaveBeenCalled();
  });
  it("rejects malformed and oversized employee settings before storage", async () => {
    const f = fixture({data: null, error: null});
    expect((await workspaceRequest(f.user, {op: "save", record: {kind: "employee", employeeId: "unknown", config: {rules: "x".repeat(201)}}})).status).toBe(400);
    expect(f.from).not.toHaveBeenCalled();
  });
  it("rejects malformed input before touching storage", async () => {
    const f = fixture({ data: null, error: null });
    expect(
      (await workspaceRequest(f.user, { op: "save", record: { kind: "conversation", title: "" } }))
        .status,
    ).toBe(400);
    expect(f.from).not.toHaveBeenCalled();
  });
  it("only creates records for the verified owner", async () => {
    const row = {
      id: item,
      content: encodeWorkspace({ kind: "conversation", title: "Research" }),
      created_at: "today",
    };
    const f = fixture({ data: row, error: null });
    expect(
      (
        await workspaceRequest(f.user, {
          op: "save",
          record: { kind: "conversation", title: "Research" },
        })
      ).status,
    ).toBe(200);
    expect(f.q["insert"]).toHaveBeenCalledWith({ user_id: uid, content: row.content });
  });
  it("never edits a missing/another owner's record", async () => {
    const f = fixture({ data: null, error: null });
    expect(
      (await workspaceRequest(f.user, { op: "rule", id: item, text: "Use Telugu" })).status,
    ).toBe(404);
    expect(f.q["eq"]).toHaveBeenCalledWith("user_id", uid);
    expect(f.q["update"]).not.toHaveBeenCalled();
  });
  it("cannot convert ordinary AURA memory into workspace metadata", async () => {
    const f = fixture({
      data: { id: item, content: "[identity] Deepak", created_at: "today" },
      error: null,
    });
    expect((await workspaceRequest(f.user, { op: "delete", id: item })).status).toBe(404);
    expect(f.q["delete"]).not.toHaveBeenCalled();
  });
  it("rejects changing a goal into a conversation", async () => {
    const f = fixture({
      data: {
        id: item,
        content: encodeWorkspace({
          kind: "goal",
          title: "Goal",
          notes: "",
          status: "active",
          target: "",
        }),
        created_at: "today",
      },
      error: null,
    });
    expect(
      (
        await workspaceRequest(f.user, {
          op: "save",
          id: item,
          record: { kind: "conversation", title: "New" },
        })
      ).status,
    ).toBe(400);
  });
  it("reports read/write failure instead of empty success", async () => {
    const f = fixture({ data: null, error: { message: "unavailable" } });
    expect((await workspaceRequest(f.user, { op: "list" })).status).toBe(503);
    expect((await workspaceRequest(f.user, { op: "rule", text: "Use Telugu" })).status).toBe(503);
  });
  it("checks actual owner metadata before assigning a task", async () => {
    const f = fixture({ data: null, error: null });
    expect(await validateWorkspaceLinks(f.user, item)).toBe(false);
    expect(f.q["eq"]).toHaveBeenCalledWith("user_id", uid);
  });
  it("accepts owned conversation but not an objective as conversation", async () => {
    const f = fixture({
      data: {
        id: item,
        content: encodeWorkspace({ kind: "conversation", title: "Research" }),
        created_at: "today",
      },
      error: null,
    });
    expect(await validateWorkspaceLinks(f.user, item)).toBe(true);
    expect(await validateWorkspaceLinks(f.user, undefined, item)).toBe(false);
  });
  it("does not claim task grouping saved when insertion failed", async () => {
    const f = fixture({ data: null, error: { message: "offline" } });
    await expect(saveTaskWorkspace(f.user, item, uid)).rejects.toThrow("couldn't save");
  });
  it("paginates workspace records with a stable tie-breaker", async () => {
    const f = fixture({ data: [], error: null });
    expect((await workspaceRequest(f.user, { op: "list", offset: 50 })).status).toBe(200);
    expect(f.q["range"]).toHaveBeenCalledWith(50, 99);
    expect(f.q["order"]).toHaveBeenCalledWith("id", { ascending: false });
  });
  it("never accepts user-supplied task associations via record saves", async () => {
    const f = fixture({ data: null, error: null });
    expect(
      (
        await workspaceRequest(f.user, {
          op: "save",
          record: { kind: "link", taskId: item, conversationId: uid, goalId: null },
        })
      ).status,
    ).toBe(400);
    expect(f.q["insert"]).not.toHaveBeenCalled();
  });
});

describe("MAX safe side chat deletion", () => {
  it("clears only owned links in a batch and preserves tasks/files", async () => {
    const f = fixture({ data: null, error: null });
    const conversation = {
      id: item,
      content: encodeWorkspace({ kind: "conversation", title: "Research" }),
      created_at: "today",
    };
    const linked = {
      id: "00000000-0000-4000-8000-000000000003",
      content: encodeWorkspace({ kind: "link", taskId: uid, conversationId: item, goalId: null }),
      created_at: "today",
    };
    f.q["maybeSingle"]!.mockResolvedValue({ data: conversation, error: null });
    let read = 0;
    f.q["then"]!.mockImplementation((resolve: (v: unknown) => unknown) =>
      Promise.resolve({ data: read++ === 0 ? [linked] : [], error: null }).then(resolve),
    );
    expect((await workspaceRequest(f.user, { op: "delete", id: item })).status).toBe(200);
    expect(f.q["upsert"]).toHaveBeenCalledWith(
      [
        {
          id: linked.id,
          user_id: uid,
          created_at: "today",
          content: encodeWorkspace({
            kind: "link",
            taskId: uid,
            conversationId: null,
            goalId: null,
          }),
        },
      ],
      { onConflict: "id" },
    );
    expect(f.from.mock.calls.every((c) => c[0] === "memories")).toBe(true);
  });
  it("keeps the conversation when clearing a linked record failed", async () => {
    const f = fixture({ data: null, error: null });
    f.q["maybeSingle"]!.mockResolvedValue({
      data: {
        id: item,
        content: encodeWorkspace({ kind: "conversation", title: "Research" }),
        created_at: "today",
      },
      error: null,
    });
    const linked = {
      id: uid,
      content: encodeWorkspace({ kind: "link", taskId: uid, conversationId: item, goalId: null }),
      created_at: "today",
    };
    let read = 0;
    f.q["then"]!.mockImplementation((resolve: (v: unknown) => unknown) =>
      Promise.resolve(
        read++ === 0
          ? { data: [linked], error: null }
          : { data: null, error: { message: "failed" } },
      ).then(resolve),
    );
    expect((await workspaceRequest(f.user, { op: "delete", id: item })).status).toBe(503);
    expect(f.q["delete"]).not.toHaveBeenCalled();
  });
});
