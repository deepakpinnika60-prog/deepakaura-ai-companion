import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/usage")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { kind } = (await request.json().catch(() => ({}))) as { kind?: string };
        if (kind !== "file") return Response.json({ error: "Unknown usage type" }, { status: 400 });
        const { consumeUsage } = await import("@/lib/usage.server");
        const r = await consumeUsage(request, "file");
        return Response.json(r, { status: r.ok ? 200 : (r.status ?? 429) });
      },
    },
  },
});
