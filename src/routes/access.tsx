import { createFileRoute, redirect } from "@tanstack/react-router";

/** Preserve old bookmarks without retaining the retired shared-password gate. */
export const Route = createFileRoute("/access")({
  beforeLoad: () => { throw redirect({ to: "/", statusCode: 301 }); },
});
