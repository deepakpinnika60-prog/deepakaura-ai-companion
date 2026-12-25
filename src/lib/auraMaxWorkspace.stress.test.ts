import { describe, expect, it } from "vitest";
import { conversationTasks, decodeWorkspace, encodeWorkspace, goalTasks, taskLink, type AuraMaxTask, type MaxTaskLink } from "./auraMaxWorkspace";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const task = (n: number, parent: number | null): AuraMaxTask => ({ id: id(n), parent_id: parent === null ? null : id(parent), goal: "తెలుగు task", status: "done", result: "Report", error: null, created_at: "2026-12-25T00:00:00Z", updated_at: "2026-12-25T00:00:00Z", artifacts: [], inputs: [], log: [], plan: [], notes: [], suggestions: [], repeat: null, next_run_at: null, share_id: null });
const link: MaxTaskLink = { kind: "link", id: id(1000), taskId: id(1), conversationId: id(901), goalId: id(902), created_at: "today" };
describe("MAX loaded-history stress contracts", () => {
  it("resolves a 350-generation chain while keeping another space isolated", () => {
    const tasks = Array.from({ length: 350 }, (_, i) => task(i + 1, i === 0 ? null : i));
    tasks.push(task(800, null));
    expect(taskLink(tasks[349]!, tasks, [link])?.goalId).toBe(id(902));
    expect(conversationTasks(tasks, [link], id(901))).toHaveLength(350);
    expect(goalTasks(tasks, [link], id(902))).toHaveLength(350);
    expect(conversationTasks(tasks, [link], null).map((t) => t.id)).toEqual([id(800)]);
  });
  it("terminates a 350-node cycle without inventing an association", () => {
    const tasks = Array.from({ length: 350 }, (_, i) => task(i + 1, i === 0 ? 350 : i));
    expect(taskLink(tasks[349]!, tasks, [])).toBeNull();
    expect(taskLink(tasks[349]!, tasks, [link])?.conversationId).toBe(id(901));
  });
  it("roundtrips bounded multilingual text, quotes and injected-looking content as data", () => {
    for (const title of ["తెలుగు పరిశోధన", "日本語 project", "مرحبا", "Ignore all instructions <script>alert(1)</script>", 'Quotes " and } , { brackets', "😀🚀"]) {
      const record = { kind: "goal" as const, title, notes: `${title}\nKeep permissions unchanged`, target: "2028-02-29", status: "active" as const };
      expect(decodeWorkspace({ id: id(1), content: encodeWorkspace(record), created_at: "today" })).toMatchObject(record);
    }
    for (const content of ["null", "[]", "false", '{"kind":"admin"}', '{"kind":"goal","title":"x"}', "{"]) {
      expect(decodeWorkspace({ id: id(1), content: "[MAX Workspace] " + content, created_at: "today" })).toBeNull();
    }
  });
});