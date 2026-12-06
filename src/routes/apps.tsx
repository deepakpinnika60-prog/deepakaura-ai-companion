import { createFileRoute } from "@tanstack/react-router";
import { AuraAppBoundary } from "@/components/AuraAppBoundary";
import { AuraAppsLibrary } from "@/components/AuraAppsLibrary";
export const Route = createFileRoute("/apps")({
  head: () => ({
    meta: [
      { title: "AURA My Apps — your personal app collection" },
      {
        name: "description",
        content: "Build, save and open your private prompt-created AURA apps.",
      },
      { property: "og:title", content: "AURA My Apps" },
      { property: "og:description", content: "Your personal collection of prompt-created tools." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AuraAppBoundary>{(uid) => <AuraAppsLibrary uid={uid} />}</AuraAppBoundary>,
});
