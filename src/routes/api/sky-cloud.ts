import { createFileRoute } from "@tanstack/react-router";
import { getRequestUser, signInRequired } from "@/lib/requestAuth.server";
import { cloudStatus } from "@/lib/skycloud/skyCloudMode";

/**
 * What Sky Cloud's Cloud mode can really do right now: which providers are set up, whether the cloud
 * computer's key works, and what is missing. It reports; it starts nothing. Cloud tasks themselves
 * are started, paused, resumed and stopped through the task engine (/api/max), which does its own checks.
 * Signed-in callers only: the answer says which services the owner has connected.
 */
export const Route = createFileRoute("/api/sky-cloud")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await getRequestUser(request);
        if (!user) return signInRequired();
        const { cloudProviders } = await import("@/lib/skycloud/skyCloudProviders.server");
        const { featurePaused } = await import("@/lib/appSettings.server");
        const [providers, paused] = await Promise.all([cloudProviders(request.signal), featurePaused("max_enabled")]);
        const status = cloudStatus(providers);
        return Response.json(paused ? { ...status, ready: false, line: paused } : status, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
