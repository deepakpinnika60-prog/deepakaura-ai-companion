export type Source = { title: string; url: string; snippet?: string };

function hostOf(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}

/** Perplexity-style horizontal source cards. */
export function SourceCards({ sources }: { sources: Source[] }) {
  if (!sources.length) return null;
  return (
    <div className="mb-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
      {sources.map((s, i) => (
        <a key={s.url + i} href={s.url} target="_blank" rel="noreferrer"
          className="flex w-44 shrink-0 flex-col gap-1 rounded-xl border border-border bg-secondary/60 p-2.5 text-left transition-colors hover:bg-secondary">
          <span className="line-clamp-2 text-xs font-medium leading-snug text-foreground">{s.title}</span>
          <span className="mt-auto flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <img src={`https://www.google.com/s2/favicons?sz=32&domain=${hostOf(s.url)}`} alt="" className="h-3.5 w-3.5 rounded-sm" />
            <span className="truncate">{hostOf(s.url)}</span>
            <span className="ml-auto">{i + 1}</span>
          </span>
        </a>
      ))}
    </div>
  );
}
