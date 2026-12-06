import { z } from "zod";

/** All cloud app data stays in the owning app's namespace. */
const base = { appId: z.string().uuid() };
const key = z.string().trim().min(1).max(200);
const value = z.json().refine((v) => new TextEncoder().encode(JSON.stringify(v)).length <= 102400, "App record is too large.");
export const appDataInput = z.discriminatedUnion("action", [
  z.object({ ...base, action: z.literal("get"), key }),
  z.object({ ...base, action: z.literal("set"), key, value }),
  z.object({ ...base, action: z.literal("delete"), key }),
  z.object({ ...base, action: z.literal("list"), after: key.optional() }),
]);
export type AppDataInput = z.infer<typeof appDataInput>;

/** Validate an opaque-frame call before attaching the parent's credentials. */
export function appDataCall(appId: string, input: unknown): AppDataInput | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const parsed = appDataInput.safeParse({ ...input, appId });
  return parsed.success ? parsed.data : null;
}