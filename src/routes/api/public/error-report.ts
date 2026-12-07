import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const Body = z.object({
  message: z.string().min(1).max(500),
  stack: z.string().max(3000).optional(),
  route: z.string().max(200).optional(),
  email: z.string().max(200).optional(),
  source: z.string().max(30).optional(),
});

export const Route = createFileRoute("/api/public/error-report")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = Body.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return new Response("bad", { status: 400 });
        const { reportError } = await import("@/lib/errorReport.server");
        // Browsers may not claim server-side sources; those are reserved for AURA's own checks.
        const source = parsed.data.source && !["health", "server", "provider"].includes(parsed.data.source) ? parsed.data.source : "client";
        await reportError({ ...parsed.data, source });
        return Response.json({ ok: true });
      },
    },
  },
});
