import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  AppWindow,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { auraAppsAction } from "@/lib/auraApps.functions";
import { generateApp } from "@/lib/auraAppGeneration";
import { appDocument, isRunnableApp } from "@/lib/auraApps";
import { APP_STARTERS } from "@/lib/appBuilder";
export function AuraAppsLibrary({ uid }: { uid: string }) {
  const action = useServerFn(auraAppsAction),
    client = useQueryClient(),
    navigate = useNavigate();
  const { data } = useSuspenseQuery({
    queryKey: ["aura-apps", uid],
    queryFn: () => action({ data: { action: "list" } }),
  });
  const [search, setSearch] = useState(""),
    [prompt, setPrompt] = useState(""),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null),
    upload = useRef<HTMLInputElement>(null),
    input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const apps = (data.apps ?? []).filter((app) =>
    app.title.toLowerCase().includes(search.toLowerCase()),
  );
  async function save(title: string, content: string) {
    const result = await action({ data: { action: "save", title, content } });
    await client.invalidateQueries({ queryKey: ["aura-apps", uid] });
    if (result.app) await navigate({ to: "/apps/$appId", params: { appId: result.app.id } });
  }
  async function build() {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setError("");
    setStatus("Building your app…");
    const abort = new AbortController();
    controller.current = abort;
    const timer = setTimeout(() => abort.abort(), 150000);
    try {
      const artifact = await generateApp(prompt, abort.signal, setStatus);
      setStatus("Saving your app…");
      await save(artifact.name.replace(/\.html$/i, ""), artifact.content);
    } catch (e) {
      setError(
        abort.signal.aborted
          ? "App creation stopped. Nothing was saved."
          : e instanceof Error
            ? e.message
            : "Could not build this app.",
      );
    } finally {
      clearTimeout(timer);
      controller.current = null;
      setBusy(false);
    }
  }
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-background/85 px-3 backdrop-blur sm:h-16 sm:px-8">
        <Button asChild variant="ghost" size="sm">
          <Link to="/">
            <ArrowLeft />
            AURA
          </Link>
        </Button>
        <span className="text-xs text-muted-foreground">My Apps</span>
        <Button
          variant="ghost"
          size="icon"
          title="Import HTML app"
          aria-label="Import HTML app"
          onClick={() => upload.current?.click()}
          disabled={busy}
        >
          <Upload />
        </Button>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-8 sm:pt-12">
        <section className="relative mb-10 overflow-hidden rounded-2xl border border-border bg-linear-to-br from-primary/15 via-card to-background p-5 sm:p-8">
          <div className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-primary/20 blur-3xl" aria-hidden />
          <p className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-primary">
            <Sparkles className="size-3.5" /> AURA App Builder
          </p>
          <h1 className="font-serif text-3xl leading-tight sm:text-5xl">Describe it. AURA builds the whole app.</h1>
          <p className="mt-3 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Full apps and games with real pictures, animations and saved data. They work on phone and desktop, can use AURA&apos;s AI and live web search, and install to your home screen.
          </p>
          <form
            className="mt-6 rounded-xl border border-border bg-background/80 p-3 shadow-lg backdrop-blur focus-within:border-primary/60"
            onSubmit={(e) => {
              e.preventDefault();
              void build();
            }}
          >
            <label htmlFor="app-prompt" className="sr-only">
              What would you like to build?
            </label>
            <div className="flex items-end gap-2">
              <textarea
                ref={input}
                id="app-prompt"
                aria-label="App prompt"
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                disabled={busy}
                placeholder="A Spotify-style music app, a match-3 game, a study planner…"
                className="min-h-20 min-w-0 flex-1 resize-none bg-transparent px-1 text-base leading-7 outline-hidden placeholder:text-muted-foreground"
              />
              <Button
                type={busy ? "button" : "submit"}
                size="icon"
                className="size-11 shrink-0 rounded-full"
                disabled={!busy && !prompt.trim()}
                aria-label={busy ? "Stop building" : "Build app"}
                title={busy ? "Stop building" : "Build app"}
                onClick={busy ? () => controller.current?.abort() : undefined}
              >
                {busy ? <Square /> : <ArrowUp />}
              </Button>
            </div>
            {busy && (
              <p role="status" className="mt-2 flex items-center gap-2 px-1 text-sm text-primary">
                <Loader2 className="size-4 animate-spin" />
                {status} Big apps take up to two minutes.
              </p>
            )}
            {error && (
              <p role="alert" className="mt-2 break-words px-1 text-sm text-destructive">
                {error}
              </p>
            )}
          </form>
          <div className="mt-5 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
            {APP_STARTERS.map((s) => (
              <button
                key={s.title}
                type="button"
                disabled={busy}
                onClick={() => {
                  setPrompt(s.prompt);
                  input.current?.focus();
                }}
                className="flex shrink-0 items-center gap-2 rounded-full border border-border bg-card/80 px-3.5 py-2 text-sm transition-colors hover:border-primary/60 hover:bg-primary/10 disabled:opacity-50"
              >
                <span aria-hidden>{s.emoji}</span>
                {s.title}
              </button>
            ))}
          </div>
        </section>
        <div className="mb-5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
          <h2 className="min-w-0 truncate text-lg font-medium">
            Your collection <span className="text-sm tabular-nums text-muted-foreground">· {data.apps?.length ?? 0}</span>
          </h2>
          <label className="flex w-40 min-w-0 items-center gap-2 rounded-full border border-border px-3 py-1.5 sm:w-56">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input
              aria-label="Search apps"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search apps"
              className="w-full min-w-0 bg-transparent text-sm outline-hidden"
            />
          </label>
        </div>
        {apps.length === 0 ? (
          <div className="grid min-h-56 place-content-center justify-items-center gap-4 rounded-2xl border border-dashed border-border text-center">
            <AppWindow className="size-10 text-primary" />
            <p className="font-serif text-2xl">
              {search ? "No matching apps" : "Your collection starts here"}
            </p>
            <Button variant="ghost" onClick={() => input.current?.focus()}>
              <Plus />
              New app
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
            {apps.map((app, index) => (
              <article
                key={app.id}
                className="group overflow-hidden rounded-xl border border-border bg-card transition-all hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-lg"
              >
                <Link to="/apps/$appId" params={{ appId: app.id }} className="block">
                  <AppThumbnail title={app.title} content={app.content} live={index < 9} />
                  <div className="p-3 sm:p-4">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                      <h3 className="min-w-0 truncate text-sm font-medium sm:text-base">{app.title}</h3>
                      <ArrowUpRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Updated {new Date(app.updated_at).toLocaleDateString()}
                    </p>
                  </div>
                </Link>
                <div className="flex justify-end border-t border-border px-2 py-0.5">
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Delete app"
                    aria-label={`Delete ${app.title}`}
                    onClick={async () => {
                      if (!window.confirm(`Delete ${app.title}? This cannot be undone.`)) return;
                      try {
                        await action({ data: { action: "delete", id: app.id } });
                        localStorage.removeItem(`aura:app:${uid}:${app.id}`);
                        await client.invalidateQueries({ queryKey: ["aura-apps", uid] });
                        toast.success("App deleted");
                      } catch {
                        toast.error("Could not delete app.");
                      }
                    }}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
        <input
          ref={upload}
          hidden
          type="file"
          accept=".html,.htm,.svg"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setError("");
            if (file.size > 180000) {
              setError("This app is too large to import.");
              return;
            }
            setBusy(true);
            try {
              const content = await file.text();
              if (!isRunnableApp(content)) throw new Error("Choose a complete HTML or SVG app.");
              await save(file.name.replace(/\.(html?|svg)$/i, ""), content);
            } catch (e) {
              setError(e instanceof Error ? e.message : "Import failed.");
            } finally {
              setBusy(false);
            }
          }}
        />
      </main>
    </div>
  );
}

/** A live, non-interactive miniature of the app itself — the best "picture" of what it does. */
function AppThumbnail({ title, content, live }: { title: string; content: string; live: boolean }) {
  return (
    <div className="relative aspect-[4/3] overflow-hidden border-b border-border bg-linear-to-br from-primary/20 via-muted to-card">
      {live ? (
        <iframe
          title={`${title} preview`}
          aria-hidden
          tabIndex={-1}
          loading="lazy"
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          srcDoc={appDocument(content, {}, "thumbnail")}
          className="pointer-events-none absolute left-0 top-0 h-[400%] w-[400%] origin-top-left scale-25 border-0"
        />
      ) : (
        <div className="grid h-full place-content-center">
          <span className="font-serif text-4xl text-primary">{title.slice(0, 1).toUpperCase()}</span>
        </div>
      )}
    </div>
  );
}
