import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";

export const getAuraAccess = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "private, no-store");
  const { accessStatus } = await import("./auraAccess.server");
  return accessStatus();
});
export const unlockAuraAccess = createServerFn({ method: "POST" })
  .inputValidator(z.object({ password: z.string().min(1).max(512) }))
  .handler(async ({ data }) => {
    const { unlockAccess } = await import("./auraAccess.server");
    return unlockAccess(data.password);
  });
export const lockAuraAccess = createServerFn({ method: "POST" }).handler(async () => {
  const { lockAccess } = await import("./auraAccess.server");
  return lockAccess();
});
