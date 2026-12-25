import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { LockKeyhole, ArrowRight } from "lucide-react";
import { getAuraAccess, unlockAuraAccess } from "@/lib/auraAccess.functions";

export const Route = createFileRoute("/access")({
  loader: () => getAuraAccess(),
  head: () => ({
    meta: [
      { title: "Private access — AURA & MAX" },
      { name: "description", content: "Temporary password access to AURA and MAX by Neuron." },
      { property: "og:title", content: "Private access — AURA & MAX" },
      {
        property: "og:description",
        content: "Temporary password access to AURA and MAX by Neuron.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AccessPage,
});
function AccessPage() {
  const status = Route.useLoaderData();
  const unlock = useServerFn(unlockAuraAccess);
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <main className="flex min-h-svh items-center justify-center bg-background p-6 text-foreground">
      <section className="w-full max-w-md rounded-3xl border border-border bg-card p-8 shadow-xl">
        <p className="mb-8 text-xs font-semibold tracking-[0.3em] text-muted-foreground">
          NEURON · PRIVATE ACCESS
        </p>
        <LockKeyhole className="mb-5 h-9 w-9 text-primary" aria-hidden="true" />
        <h1 className="text-3xl font-semibold tracking-tight">Enter your password</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          AURA and MAX are temporarily password protected. Normal login and sign-up are on hold.
        </p>
        <form
          className="mt-7 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setError("");
            try {
              const result = await unlock({ data: { password } });
              if (!result.ok) {
                setError(result.message);
                return;
              }
              setPassword("");
              await router.invalidate();
              await router.navigate({ to: "/max" });
            } catch {
              setError("Could not unlock the website. Please try again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label htmlFor="access-password" className="block text-sm font-medium">
            Access password
          </label>
          <input
            id="access-password"
            name="password"
            type="password"
            autoComplete="current-password"
            maxLength={512}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby="access-error"
            className="w-full rounded-xl border border-input bg-background px-4 py-3 focus-visible:outline-2 focus-visible:outline-primary"
          />
          <p id="access-error" role="alert" className="text-sm text-destructive">
            {error ||
              (!status.configured
                ? "The access password has not been set yet. The website remains locked."
                : "")}
          </p>
          <button
            type="submit"
            disabled={busy || !ready}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-medium text-primary-foreground disabled:opacity-50"
          >
            {busy ? "Checking…" : "Unlock website"}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
        <p className="mt-6 text-xs leading-5 text-muted-foreground">
          Access lasts 24 hours. This opens the screens, not a Google account. Saved work and
          account services still need Lovable Cloud.
        </p>
      </section>
    </main>
  );
}
