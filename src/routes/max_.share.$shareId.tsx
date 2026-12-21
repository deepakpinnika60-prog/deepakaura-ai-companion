import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { RichAnswer } from "@/components/RichAnswer";
import { getSharedMax } from "@/lib/maxShare.functions";
import { sourceLinks } from "@/lib/maxCore";
import { SourceCards } from "@/components/MaxSources";
import { AuraMaxBrand } from "@/components/AuraMaxBrand";

export const Route = createFileRoute("/max_/share/$shareId")({
  loader: async ({ params }) => {
    const r = await getSharedMax({ data: { shareId: params.shareId } }).catch(() => null);
    if (!r) throw notFound();
    return r;
  },
  head: ({ loaderData }) => {
    const t = loaderData ? `${loaderData.goal.slice(0, 60)} — MAX by Neuron` : "Shared MAX result";
    const d = loaderData ? loaderData.result.replace(/[#*_`>|\[\]()-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 155) : "A result finished by MAX by Neuron.";
    return { meta: [
      { title: t }, { name: "description", content: d },
      { property: "og:title", content: t }, { property: "og:description", content: d },
      { property: "og:type", content: "article" }, { name: "twitter:card", content: "summary" },
    ], links: [{ rel: "icon", type: "image/png", href: "/max-favicon.png" }] };
  },
  notFoundComponent: () => (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background p-6 text-center text-foreground">
      <h1 className="font-serif text-3xl">This link was turned off</h1>
      <p className="text-sm text-muted-foreground">The owner stopped sharing this MAX result.</p>
      <Link to="/" className="rounded-full bg-primary px-5 py-2 text-sm text-primary-foreground">Open AURA</Link>
    </div>
  ),
  errorComponent: () => <div className="p-6 text-center text-sm text-muted-foreground">Couldn't open this result.</div>,
  component: Shared,
});

function Shared() {
  const r = Route.useLoaderData();
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-4">
        <AuraMaxBrand size={40} />
        <span className="font-serif text-2xl">MAX</span>
        <span className="text-[11px] tracking-[0.2em] text-muted-foreground">SHARED RESULT</span>
        <Link to="/max" className="ml-auto rounded-full border border-border px-3 py-1.5 text-xs hover:border-aura/50">Try MAX</Link>
      </header>
      <main className="mx-auto max-w-3xl space-y-4 px-4 pb-12">
        <h1 className="font-serif text-2xl leading-snug lg:text-3xl">{r.goal}</h1>
        <p className="text-[11px] text-muted-foreground">Finished {new Date(r.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}</p>
        {r.charts.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {r.charts.map((c) => <img key={c.url} src={c.url} alt={c.name} className="w-full rounded-xl border border-border/60 bg-card" loading="lazy" />)}
          </div>
        )}
        <section className="rounded-2xl border border-border bg-card p-4"><RichAnswer text={r.result} /></section>
        <SourceCards items={sourceLinks(r.result)} />
      </main>
    </div>
  );
}
