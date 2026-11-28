import { createFileRoute } from "@tanstack/react-router";

/**
 * Durable background runner for MAX. Inngest calls this endpoint (requests are verified
 * with the signing key by the SDK); each teammate step is its own retried, saved step.
 */
async function handle(request: Request): Promise<Response> {
  const { Inngest } = await import("inngest");
  const { serve } = await import("inngest/edge");
  const { advanceMaxTask } = await import("@/lib/maxEngine.server");
  const { MAX_TICKS } = await import("@/lib/maxCore");
  const inngest = new Inngest({ id: "aura", eventKey: process.env.INNGEST_EVENT_KEY, isDev: false });
  const maxRun = inngest.createFunction(
    { id: "max-run", retries: 2, concurrency: { limit: 5 } },
    { event: "aura/max.run" },
    async ({ event, step }) => {
      const id = String((event.data as { id?: string })?.id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return { skipped: true };
      for (let i = 0; i < MAX_TICKS + 2; i++) {
        const r = await step.run(`advance-${i}`, () => advanceMaxTask(id));
        if (r.finished) return r;
        if (r.busy) await step.sleep(`wait-${i}`, "40s");
      }
      return { finished: false };
    },
  );
  const handler = serve({ client: inngest, functions: [maxRun], signingKey: process.env.INNGEST_SIGNING_KEY });
  return handler(request);
}

export const Route = createFileRoute("/api/public/inngest")({
  server: { handlers: { GET: ({ request }) => handle(request), POST: ({ request }) => handle(request), PUT: ({ request }) => handle(request) } },
});
