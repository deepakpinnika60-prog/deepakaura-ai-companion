import type { FactCheck, MaxSource } from "@/lib/maxCore";

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

/** Cited sources as tappable cards: site initial tile, title and domain (no third-party icon requests). */
export function SourceCards({ items }: { items: MaxSource[] }) {
  if (!items.length) return null;
  return (
    <section>
      <span className="px-1 text-[11px] font-medium tracking-[0.2em] text-muted-foreground">SOURCES · {items.length}</span>
      <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] sm:grid sm:grid-cols-2 sm:overflow-visible">
        {items.map((s, i) => (
          <a key={s.url} href={s.url} target="_blank" rel="noreferrer noopener"
            className="flex w-56 shrink-0 items-center gap-2.5 rounded-xl border border-border bg-card/60 px-3 py-2 transition hover:border-aura/50 sm:w-auto">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-aura/15 font-serif text-sm text-aura">{host(s.url).charAt(0).toUpperCase()}</span>
            <span className="min-w-0">
              <span className="line-clamp-1 block text-[12px] leading-snug">{s.title === host(s.url) ? `Source ${i + 1}` : s.title}</span>
              <span className="block truncate text-[11px] text-muted-foreground">{host(s.url)}</span>
            </span>
          </a>
        ))}
      </div>
    </section>
  );
}

/** How well the report's figures are backed by the sites MAX read (cross-source fact check). */
export function FactCheckCard({ check }: { check: FactCheck }) {
  if (!check.total) return null;
  const ok = check.missing.length === 0;
  return (
    <details className="group rounded-2xl border border-border/60 bg-card/60 px-4 py-3 text-sm">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1">
        <span className={`text-[11px] font-medium tracking-[0.2em] ${ok ? "text-primary" : "text-aura"}`}>FACT CHECK</span>
        <span className="text-[12px] text-muted-foreground">
          {check.total} figure{check.total > 1 ? "s" : ""} · {check.confirmed} matched on 2+ sites · {check.single} on one site
          {check.computed ? ` · ${check.computed} calculated` : ""}{check.missing.length ? ` · ${check.missing.length} not found` : ""}
        </span>
      </summary>
      <p className="mt-2 text-[12px] text-muted-foreground">
        {ok ? "Every number in this answer appears in what MAX read or calculated." : <>Double-check these — no site MAX read states them: <span className="text-foreground">{check.missing.join(", ")}</span></>}
      </p>
    </details>
  );
}
