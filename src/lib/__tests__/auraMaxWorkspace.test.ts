import { describe, expect, it } from "vitest";
import {
  conversationTasks,
  conversationParent,
  decodeWorkspace,
  encodeWorkspace,
  goalTasks,
  libraryFiles,
  taskLink,
  workspaceBodySchema,
  workspaceRecordSchema,
  type AuraMaxTask,
  type MaxTaskLink,
} from "../auraMaxWorkspace";
import { selectMemories } from "../memoryEngine";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const task = (n: number, parent: number | null = null): AuraMaxTask => ({
  id: id(n),
  parent_id: parent ? id(parent) : null,
  goal: `Task ${n}`,
  status: "done",
  created_at: `2026-12-${String(n).padStart(2, "0")}T00:00:00Z`,
  updated_at: "2026-12-24T00:00:00Z",
  result: "Report",
  error: null,
  plan: [],
  log: [],
  artifacts: [],
  notes: [],
  inputs: [],
  suggestions: [],
  repeat: null,
  next_run_at: null,
  share_id: null,
});
const link: MaxTaskLink = {
  kind: "link",
  id: id(100),
  taskId: id(1),
  conversationId: id(20),
  goalId: id(30),
  created_at: "2026-12-24",
};
describe("MAX independent workspace", () => {
  it("continuous messages inherit only their conversation and fresh tasks detach", () => {
    const ts = [task(1), task(2), task(3, 1)];
    expect(conversationParent(ts, [link], id(20), false)?.id).toBe(id(3));
    expect(conversationParent(ts, [link], null, false)?.id).toBe(id(2));
    expect(conversationParent(ts, [link], id(20), true)).toBeNull();
  });
  it("roundtrips a multilingual objective without losing criteria", () => {
    const record = {
      kind: "goal" as const,
      title: "తెలుగు పరిశోధన",
      notes: "Use sources",
      target: "2026-12-31",
      status: "active" as const,
    };
    expect(
      decodeWorkspace({ id: id(30), content: encodeWorkspace(record), created_at: "today" }),
    ).toMatchObject(record);
  });
  it("rejects invalid objective dates and empty titles", () => {
    expect(
      workspaceRecordSchema.safeParse({
        kind: "goal",
        title: " ",
        notes: "",
        target: "2026-02-30",
        status: "active",
      }).success,
    ).toBe(false);
  });
  it("ignores damaged or foreign metadata", () => {
    expect(
      decodeWorkspace({ id: id(1), created_at: "today", content: "[MAX Workspace] {" }),
    ).toBeNull();
    expect(
      decodeWorkspace({ id: id(1), created_at: "today", content: "[identity] Deepak" }),
    ).toBeNull();
  });
  it("keeps side chat tasks out of main conversation", () => {
    const ts = [task(1), task(2), task(3, 1)];
    expect(conversationTasks(ts, [link], null).map((t) => t.id)).toEqual([id(2)]);
    expect(conversationTasks(ts, [link], id(20)).map((t) => t.id)).toEqual([id(1), id(3)]);
  });
  it("inherits conversation and objective on repeated/follow-up work", () => {
    const ts = [task(1), task(2, 1), task(3, 2)];
    expect(taskLink(ts[2]!, ts, [link])?.goalId).toBe(id(30));
    expect(goalTasks(ts, [link], id(30))).toHaveLength(3);
  });
  it("uses explicit child metadata over inherited metadata", () => {
    const ts = [task(1), task(2, 1)];
    expect(
      taskLink(ts[1]!, ts, [link, { ...link, id: id(101), taskId: id(2), conversationId: id(21) }])
        ?.conversationId,
    ).toBe(id(21));
  });
  it("terminates cyclic and incomplete ancestry", () => {
    const ts = [task(1, 2), task(2, 1)];
    expect(taskLink(ts[0]!, ts, [])).toBeNull();
    expect(taskLink(task(3, 99), [], [])).toBeNull();
  });
  it("deduplicates files and filters by extension when MIME is generic", () => {
    const a = {
      name: "budget.xlsx",
      path: "owner/budget.xlsx",
      mime: "application/octet-stream",
      size: 10,
      step: "s1",
    };
    const ts = [
      { ...task(1), artifacts: [a] },
      { ...task(2), artifacts: [a] },
    ];
    expect(libraryFiles(ts, "budget", "data")).toHaveLength(1);
    expect(libraryFiles(ts, "missing", "all")).toEqual([]);
    expect(libraryFiles(ts, "", "images")).toEqual([]);
  });
  it("metadata never becomes personal model memory", () => {
    expect(
      selectMemories(
        ["[identity] Deepak", encodeWorkspace({ kind: "conversation", title: "Private topic" })],
        "topic",
      ),
    ).toEqual(["[identity] Deepak"]);
  });
  it("accepts rules but rejects arbitrary kinds and overlong values", () => {
    expect(workspaceBodySchema.safeParse({ op: "rule", text: "Use Telugu" }).success).toBe(true);
    expect(
      workspaceBodySchema.safeParse({ op: "save", record: { kind: "admin", title: "X" } }).success,
    ).toBe(false);
    expect(workspaceBodySchema.safeParse({ op: "rule", text: "x".repeat(1001) }).success).toBe(
      false,
    );
  });
  it("bounds task link lookups and paginates metadata", () => {
    expect(
      workspaceBodySchema.safeParse({
        op: "links",
        taskIds: Array.from({ length: 41 }, (_, i) => id(i)),
      }).success,
    ).toBe(false);
    expect(workspaceBodySchema.parse({ op: "list" })).toEqual({ op: "list", offset: 0 });
  });
});
