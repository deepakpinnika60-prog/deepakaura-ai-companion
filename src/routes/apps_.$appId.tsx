import { createFileRoute, Link } from "@tanstack/react-router";
import { AuraAppBoundary } from "@/components/AuraAppBoundary";
import { AuraAppRunner } from "@/components/AuraAppRunner";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/apps_/$appId")({
  head: ({ params }) => ({
    meta: [
      { title: "AURA App — your personal workspace" },
      { name: "description", content: "Run your private AURA app with isolated saved data." },
      { property: "og:title", content: "AURA App" },
      { property: "og:description", content: "A dedicated workspace for your prompt-built app." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
    links: [
      { rel: "manifest", href: `/api/public/apps/${params.appId}/manifest.webmanifest` },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  component: AppPage,
  errorComponent: () => (
    <div className="grid min-h-dvh place-content-center justify-items-center gap-5 bg-background p-6 text-foreground">
      <h1 className="font-serif text-3xl">App unavailable</h1>
      <p className="text-sm text-muted-foreground">
        This app may have been deleted or belongs to another account.
      </p>
      <Button asChild>
        <Link to="/apps">My Apps</Link>
      </Button>
    </div>
  ),
});
function AppPage() {
  const { appId } = Route.useParams();
  return <AuraAppBoundary>{(uid) => <AuraAppRunner uid={uid} id={appId} />}</AuraAppBoundary>;
}
