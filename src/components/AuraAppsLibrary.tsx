import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  AppWindow,
  Code2,
  Loader2,
  Plus,
  Search,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { auraAppsAction } from "@/lib/auraApps.functions";
import { generateApp } from "@/lib/auraAppGeneration";
import { isRunnableApp } from "@/lib/auraApps";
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
      <header className="flex h-16 items-center justify-between border-b border-border px-4 sm:px-8">
        <Button asChild variant="ghost" size="sm">
          <Link to="/">
            <ArrowLeft />
            AURA
          </Link>
        </Button>
        <span className="text-xs text-muted-foreground">Personal workspace</span>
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
      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <p className="mb-3 text-xs font-medium text-primary">AURA / APPS</p>
            <h1 className="font-serif text-4xl sm:text-5xl">My Apps</h1>
          </div>
          <span className="pb-1 text-sm tabular-nums text-muted-foreground">
            {data.apps?.length ?? 0} apps
          </span>
        </div>
        <form
          className="mb-10 border-y border-border py-5"
          onSubmit={(e) => {
            e.preventDefault();
            void build();
          }}
        >
          <label htmlFor="app-prompt" className="mb-3 block text-sm font-medium">
            What would you like to build?
          </label>
          <div className="flex items-end gap-3">
            <textarea
              ref={input}
              id="app-prompt"
              aria-label="App prompt"
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={busy}
              placeholder="A budget planner, a quiz, a tool for your day…"
              className="min-w-0 flex-1 resize-y bg-transparent text-base leading-7 outline-none placeholder:text-muted-foreground"
            />
            <Button
              type={busy ? "button" : "submit"}
              size="icon"
              disabled={!busy && !prompt.trim()}
              aria-label={busy ? "Stop building" : "Build app"}
              title={busy ? "Stop building" : "Build app"}
              onClick={busy ? () => controller.current?.abort() : undefined}
            >
              {busy ? <Square /> : <ArrowUp />}
            </Button>
          </div>
          {busy && (
            <p role="status" className="mt-4 flex items-center gap-2 text-sm text-primary">
              <Loader2 className="size-4 animate-spin" />
              {status}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-3 break-words text-sm text-destructive">
              {error}
            </p>
          )}
        </form>
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="text-sm font-medium">Your collection</h2>
          <label className="flex w-48 min-w-0 items-center gap-2 border-b border-border pb-2">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input
              aria-label="Search apps"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search apps"
              className="min-w-0 w-full bg-transparent text-sm outline-none"
            />
          </label>
        </div>
        {apps.length === 0 ? (
          <div className="grid min-h-56 place-content-center justify-items-center gap-4 border-y border-dashed border-border text-center">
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {apps.map((app) => (
              <article
                key={app.id}
                className="group overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-primary/60"
              >
                <Link to="/apps/$appId" params={{ appId: app.id }} className="block">
                  <div className="flex aspect-[16/9] items-center justify-center border-b border-border bg-muted/40">
                    <div className="relative flex size-20 items-center justify-center rounded-lg border border-primary/25 bg-primary/10">
                      <AppWindow className="size-10 text-primary" />
                      <Code2 className="absolute -bottom-2 -right-2 size-7 rounded-md bg-card p-1 text-muted-foreground" />
                    </div>
                  </div>
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="truncate text-base font-medium">{app.title}</h3>
                      <ArrowUpRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Updated {new Date(app.updated_at).toLocaleDateString()}
                    </p>
                  </div>
                </Link>
                <div className="flex justify-end border-t border-border px-3 py-1">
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
