import { createFileRoute } from "@tanstack/react-router";
import { isUnsafeSubject, parsePhotoRequest, placeholderSvg } from "@/lib/appPhoto";

/**
 * Pictures for prompt-built apps: /api/public/app-photo?q=<subject>&w=<width>&n=<which one>.
 * Redirects to a real, freely licensed photo of the subject, or answers with a calm gradient
 * when none is found, so an app never shows a broken image. Public and read-only: built apps run
 * in an isolated frame that carries no session. It uses keyless public sources only, returns no
 * private data and only ever redirects to the picture hosts it searched.
 */
function placeholder(subject: string, seconds: number) {
  return new Response(placeholderSvg(subject), {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": `public, max-age=${seconds}`, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" },
  });
}

export const Route = createFileRoute("/api/public/app-photo")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const wanted = parsePhotoRequest(new URL(request.url).searchParams);
        if (!wanted) return placeholder("", 86400);
        if (isUnsafeSubject(wanted.subject)) return placeholder(wanted.subject, 86400);
        const { findAppPhotos } = await import("@/lib/appPhoto.server");
        const photos = await findAppPhotos(wanted.subject, wanted.width, AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]));
        const url = photos[wanted.index % (photos.length || 1)];
        // Not found is retried soon: the sources are sometimes briefly busy.
        if (!url) return placeholder(wanted.subject, 120);
        return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "public, max-age=86400" } });
      },
    },
  },
});
