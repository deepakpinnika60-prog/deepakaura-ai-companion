import { z } from "zod";
import type { MaxArtifact, MaxInput, MaxLog, MaxNote, MaxStep } from "./maxCore";

export const MAX_WORKSPACE_PREFIX = "[MAX Workspace] ";
export const MAX_RULE_PREFIX = "[MAX Rule] ";
export const workspaceRecordSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("conversation"), title: z.string().trim().min(1).max(120) }),
  z.object({
    kind: z.literal("employee"),
    employeeId: z.enum(["ecommerce", "recruitment", "support", "sdr", "finance", "travel", "marketing", "logistics"]),
    config: z.object({
      business: z.string().max(200), systems: z.string().max(200),
      limit: z.string().max(200), rules: z.string().max(200), autopilot: z.boolean(),
    }),
  }),
  z.object({
    kind: z.literal("reminder"),
    title: z.string().trim().min(1).max(200),
    dueAt: z.string().datetime(),
    status: z.enum(["scheduled", "due", "done", "cancelled"]),
  }),
  z.object({
    kind: z.literal("goal"),
    title: z.string().trim().min(1).max(200),
    notes: z.string().max(2000),
    status: z.enum(["active", "paused", "done"]),
    target: z
      .string()
      .refine(
        (v) =>
          !v ||
          (/^\d{4}-\d{2}-\d{2}$/.test(v) &&
            !Number.isNaN(Date.parse(v)) &&
            new Date(v).toISOString().slice(0, 10) === v),
        "Choose a valid date",
      ),
  }),
  z.object({
    kind: z.literal("link"),
    taskId: z.string().uuid(),
    conversationId: z.string().uuid().nullable(),
    goalId: z.string().uuid().nullable(),
  }),
]);
export type WorkspaceRecord = z.infer<typeof workspaceRecordSchema>;
export type WorkspaceRow = WorkspaceRecord & { id: string; created_at: string };
export type MaxConversation = Extract<WorkspaceRow, { kind: "conversation" }>;
export type MaxObjective = Extract<WorkspaceRow, { kind: "goal" }>;
export type MaxReminder = Extract<WorkspaceRow, { kind: "reminder" }>;
export type MaxEmployeeSetup = Extract<WorkspaceRow, { kind: "employee" }>;
export type MaxTaskLink = Extract<WorkspaceRow, { kind: "link" }>;
export type MaxRule = { id: string; text: string; created_at: string };
export type MaxWorkspaceData = { records: WorkspaceRow[]; rules: MaxRule[]; hasMore: boolean };
export type AuraMaxTask = {
  id: string;
  goal: string;
  status: string;
  plan: MaxStep[];
  log: MaxLog[];
  result: string | null;
  error: string | null;
  created_at: string;
  updated_at: string;
  parent_id: string | null;
  artifacts: MaxArtifact[];
  notes: MaxNote[];
  inputs: MaxInput[];
  suggestions: string[];
  repeat: "daily" | "weekly" | null;
  next_run_at: string | null;
  share_id: string | null;
  lease_until?: string | null;
};
export const workspaceBodySchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("links"), taskIds: z.array(z.string().uuid()).max(40) }),
  z.object({ op: z.literal("list"), offset: z.number().int().min(0).max(100000).default(0) }),
  z.object({
    op: z.literal("save"),
    id: z.string().uuid().optional(),
    record: workspaceRecordSchema,
  }),
  z.object({ op: z.literal("delete"), id: z.string().uuid() }),
  z.object({
    op: z.literal("rule"),
    id: z.string().uuid().optional(),
    text: z.string().trim().min(1).max(1000),
  }),
]);
export function encodeWorkspace(record: WorkspaceRecord) {
  const parsed = workspaceRecordSchema.parse(record);
  if (parsed.kind === "reminder") {
    const { dueAt, ...rest } = parsed;
    return MAX_WORKSPACE_PREFIX + JSON.stringify({ dueAt: new Date(dueAt).toISOString(), ...rest });
  }
  return MAX_WORKSPACE_PREFIX + JSON.stringify(parsed);
}
export function decodeWorkspace(row: {
  id: string;
  content: string;
  created_at: string;
}): WorkspaceRow | null {
  if (!row.content.startsWith(MAX_WORKSPACE_PREFIX)) return null;
  try {
    const record = workspaceRecordSchema.safeParse(
      JSON.parse(row.content.slice(MAX_WORKSPACE_PREFIX.length)),
    );
    return record.success ? { ...record.data, id: row.id, created_at: row.created_at } : null;
  } catch {
    return null;
  }
}
/** Follow-up/rerun tasks inherit the nearest stored link. A broken or cyclic chain terminates safely. */
export function taskLink(
  task: AuraMaxTask,
  tasks: AuraMaxTask[],
  links: MaxTaskLink[],
): MaxTaskLink | null {
  const visited = new Set<string>();
  let item: AuraMaxTask | undefined = task;
  while (item && !visited.has(item.id)) {
    visited.add(item.id);
    const found = links.find((x) => x.taskId === item?.id);
    if (found) return found;
    item = tasks.find((x) => x.id === item?.parent_id);
  }
  return null;
}
export function conversationTasks(
  tasks: AuraMaxTask[],
  links: MaxTaskLink[],
  conversationId: string | null,
) {
  return tasks
    .filter((t) => (taskLink(t, tasks, links)?.conversationId ?? null) === conversationId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}
export function goalTasks(tasks: AuraMaxTask[], links: MaxTaskLink[], goalId: string) {
  return tasks.filter((t) => taskLink(t, tasks, links)?.goalId === goalId);
}
export function libraryFiles(tasks: AuraMaxTask[], query: string, type: string) {
  const seen = new Set<string>();
  const entries: { task: AuraMaxTask; file: MaxArtifact }[] = [];
  for (const task of tasks)
    for (const file of task.artifacts ?? []) {
      if (seen.has(file.path)) continue;
      seen.add(file.path);
      const category = file.mime.startsWith("image/")
        ? "images"
        : /spreadsheet|csv|excel/.test(file.mime) || /\.(xlsx?|csv)$/i.test(file.name)
          ? "data"
          : "documents";
      if (
        (type === "all" || type === category) &&
        `${file.name} ${task.goal}`.toLowerCase().includes(query.toLowerCase())
      )
        entries.push({ task, file });
    }
  return entries;
}

/** A continuous conversation uses only its own most recent task; a fresh task starts without ancestry. */
export function conversationParent(
  tasks: AuraMaxTask[],
  links: MaxTaskLink[],
  chat: string | null,
  fresh: boolean,
): AuraMaxTask | null {
  if (fresh) return null;
  return conversationTasks(tasks, links, chat).at(-1) ?? null;
}
