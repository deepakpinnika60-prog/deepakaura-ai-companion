import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getAuraAccess } from "@/lib/auraAccess.functions";
import { AuraAccessLock } from "@/components/AuraAccessLock";
import { MaintenanceBanner } from "@/components/MaintenanceBanner";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  redirect,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "sonner";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
    import("@/lib/errorAlert").then((m) => m.sendErrorAlert(error, "page-crash"));
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  beforeLoad: async ({ location }) => {
    if (location.pathname === "/access") return;
    const access = await getAuraAccess();
    if (!access.unlocked) throw redirect({ to: "/access" });
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "AURA — Intelligent Autonomous Platform" },
      { name: "description", content: "A unified autonomous AI platform for intelligent work, creative synthesis, and workflow automation." },
      { name: "author", content: "Deepak" },
      { property: "og:title", content: "AURA — Intelligent Autonomous Platform" },
      { property: "og:description", content: "A unified autonomous AI platform for intelligent work, creative synthesis, and workflow automation." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "AURA — Intelligent Autonomous Platform" },
      { name: "twitter:description", content: "A unified autonomous AI platform for intelligent work, creative synthesis, and workflow automation." },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@300;400;500;600;700&family=Exo+2:wght@200;300;400;500;600&display=swap" },
      { rel: "icon", type: "image/png", href: "/favicon.png?v=halo" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png?v=halo" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: (props) => <ErrorComponent error={props.error as Error} reset={props.reset} />,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  useEffect(() => {
    import("@/lib/errorAlert").then((m) => m.installErrorAlerts());
    // Phone app: a tap on a "MAX finished" notification opens that task.
    import("@/lib/maxPush").then((m) => m.listenForPushTaps()).catch(() => {});
  }, []);

  // AURA Desktop app opens the site with ?auraPair=CODE — pair automatically, no manual steps.
  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("auraPair");
    if (!code) return;
    url.searchParams.delete("auraPair");
    window.history.replaceState(null, "", url.toString());
    import("@/lib/auraDesktop").then(({ pairDesktop, desktopToken }) => {
      if (!desktopToken()) pairDesktop(code).catch(() => {});
    });
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <AuraAccessLock />
      <MaintenanceBanner />
      <Toaster position="top-center" theme="dark" richColors />
    </QueryClientProvider>
  );
}
