import { createFileRoute } from "@tanstack/react-router";

/** Compatibility endpoint: hosted-provider mode, no GPU or paid upstream probing. */
export const Route = createFileRoute("/api/brain-status")({
  server: {
    handlers: {
      GET: async () => {
        return Response.json(
          { online: null, gpu: false, mode: "cloud", latencyMs: null },
          { headers: { "Cache-Control": "no-store" } },
        );
      },
    },
  },
});
