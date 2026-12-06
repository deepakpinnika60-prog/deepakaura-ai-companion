import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/apps/$appId/manifest.webmanifest")({
  server: {
    handlers: {
      GET: ({ params }) => {
        if (!/^[0-9a-f-]{36}$/i.test(params.appId))
          return new Response("Not found", { status: 404 });
        const start = `/apps/${params.appId}`;
        return new Response(
          JSON.stringify({
            id: start,
            name: "AURA App",
            short_name: "AURA App",
            start_url: start,
            scope: "/apps/",
            display: "standalone",
            icons: [{ src: "/aura-icon.png", sizes: "512x512", type: "image/png", purpose: "any" }],
          }),
          {
            headers: {
              "Content-Type": "application/manifest+json",
              "Cache-Control": "public, max-age=3600",
            },
          },
        );
      },
    },
  },
});
