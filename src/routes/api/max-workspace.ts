import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/max-workspace")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { getRequestUser } = await import("@/lib/requestAuth.server");
        const user = await getRequestUser(request);
        if (!user)
          return Response.json({ error: "Sign in to use your MAX workspace." }, { status: 401 });
        try {
          const { workspaceRequest } = await import("@/lib/auraMaxWorkspace.server");
          const result = await workspaceRequest(user, await request.json().catch(() => null));
          result.headers.set("Cache-Control", "private, no-store");
          return result;
        } catch {
          return Response.json(
            { error: "Your MAX workspace is unavailable. Try again." },
            { status: 503 },
          );
        }
      },
    },
  },
});
