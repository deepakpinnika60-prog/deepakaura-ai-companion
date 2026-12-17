import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowUp,
  Check,
  Code2,
  Download,
  History,
  Loader2,
  Pencil,
  RotateCcw,
  Save,
  Smartphone,
  Square,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { toast } from "sonner";
import { auraAppsAction, reportAppBuild } from "@/lib/auraApps.functions";
import { APP_SANDBOX, appDocument, appStateKey, validAppState, type AppState } from "@/lib/auraApps";
import { generateApp, trackedBuild } from "@/lib/auraAppGeneration";
import { standaloneApp } from "@/lib/appKit";
import { authHeaders } from "@/lib/authHeaders";
import { appDataCall } from "@/lib/appData";
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};
export function AuraAppRunner({ uid, id }: { uid: string; id: string }) {
  const reportBuild = useServerFn(reportAppBuild);
  const action = useServerFn(auraAppsAction),
    client = useQueryClient();
  const { data } = useSuspenseQuery({
    queryKey: ["aura-app", uid, id],
    queryFn: () => action({ data: { action: "get", id } }),
  });
  const app = data.app;
  const [snapshot, setSnapshot] = useState<AppState | null>(null),
    [reload, setReload] = useState(0),
    [ready, setReady] = useState(false),
    [error, setError] = useState(""),
    [sheet, setSheet] = useState<"edit" | "history" | "install" | null>(null),
    [code, setCode] = useState(""),
    [prompt, setPrompt] = useState(""),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [saved, setSaved] = useState(false);
  const [versions, setVersions] = useState<
    { id: string; title: string; content: string; created_at: string }[]
  >([]);
  const frame = useRef<HTMLIFrameElement>(null),
    state = useRef<AppState>({}),
    abort = useRef<AbortController | null>(null),
    install = useRef<InstallEvent | null>(null);
  const channel = useMemo(
    () => `aura-${id}-${reload}-${Math.random().toString(36).slice(2)}`,
    [id, reload, app?.content],
  );
  useEffect(() => {
    let stored: unknown = {};
    try {
      stored = JSON.parse(localStorage.getItem(appStateKey(uid, id)) ?? "{}");
    } catch {
      setError("Saved app data could not be read.");
    }
    state.current = validAppState(stored) ? stored : {};
    setSnapshot(state.current);
    return () => abort.current?.abort();
  }, [uid, id]);
  useEffect(() => {
    setReady(false);
    setCode(app?.content ?? "");
    setSaved(false);
  }, [app?.content, reload]);
  useEffect(() => {
    const capture = (event: Event) => {
      event.preventDefault();
      install.current = event as InstallEvent;
    };
    window.addEventListener("beforeinstallprompt", capture);
    return () => window.removeEventListener("beforeinstallprompt", capture);
  }, []);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (
        event.source !== frame.current?.contentWindow ||
        event.origin !== "null" ||
        !event.data ||
        event.data.auraApp !== channel
      )
        return;
      if (event.data.type === "state" && validAppState(event.data.state)) {
        state.current = event.data.state;
        try {
          localStorage.setItem(appStateKey(uid, id), JSON.stringify(state.current));
          setSaved(true);
        } catch {
          setError("Device storage is full. Download your app data before closing.");
        }
      }
      if (event.data.type === "ai" && typeof event.data.id === "number" && ["ask", "search", "images"].includes(event.data.kind)) {
        // In-app AURA intelligence: the opaque frame asks, the page calls AURA with the user's session and returns only the result.
        const target = frame.current?.contentWindow;
        const reply = (body: { result?: unknown; error?: string }) =>
          target?.postMessage({ auraApp: channel, type: "aiResult", id: event.data.id, ...body }, "*");
        void (async () => {
          try {
            const res = await fetch("/api/app-ai", {
              method: "POST",
              headers: { "Content-Type": "application/json", ...(await authHeaders()) },
              body: JSON.stringify({ kind: event.data.kind, input: String(event.data.input ?? "") }),
            });
            const data = (await res.json().catch(() => ({}))) as { result?: unknown; error?: string };
            reply(res.ok ? { result: data.result } : { error: data.error ?? "AURA is unavailable right now." });
          } catch {
            reply({ error: "AURA is unavailable right now." });
          }
        })();
      }
      if (event.data.type === "data" && Number.isSafeInteger(event.data.id)) {
        const target = frame.current?.contentWindow;
        const requestId = event.data.id;
        const input = appDataCall(id, event.data);
        const reply = (body: { result?: unknown; error?: string }) =>
          target?.postMessage({ auraApp: channel, type: "dataResult", id: requestId, ...body }, "*");
        if (!input) { reply({ error: "Invalid app data request." }); return; }
        void (async () => {
          try {
            const res = await fetch("/api/app-data", {
              method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) },
              body: JSON.stringify(input),
            });
            const response = await res.json() as { result?: unknown; error?: string };
            reply(res.ok ? { result: response.result } : { error: response.error ?? "App data is unavailable." });
          } catch { reply({ error: "App data is unavailable. Check your connection." }); }
        })();
      }
      if (event.data.type === "ready") setReady(true);
      if (event.data.type === "error")
        setError(
          typeof event.data.message === "string"
            ? event.data.message
            : "This app encountered an error.",
        );
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [uid, id, channel]);
  // Only the initial snapshot is passed to the frame; state changes must not reload it.
  const document = useMemo(
    () => (app && snapshot ? appDocument(app.content, snapshot, channel, true) : ""),
    [app?.content, snapshot, channel],
  );
  if (!app) return null;
  function download(content: string, name: string, type = "text/plain") {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = window.document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function refresh() {
    setSnapshot({ ...state.current });
    setReload((n) => n + 1);
    setError("");
  }
  async function save(content: string, title = app?.title ?? "App") {
    if (!app) return;
    await action({ data: { action: "save", id, title, content } });
    setSnapshot({ ...state.current });
    await Promise.all([
      client.invalidateQueries({ queryKey: ["aura-app", uid, id] }),
      client.invalidateQueries({ queryKey: ["aura-apps", uid] }),
    ]);
    toast.success("App updated. Your data is kept.");
  }
  async function revise() {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setStatus("Updating your app…");
    const controller = new AbortController();
    abort.current = controller;
    const timer = setTimeout(() => controller.abort(), 600000);
    try {
      const result = await trackedBuild("update", prompt, controller.signal, (entry) => reportBuild({ data: entry }), () =>
        generateApp(prompt, controller.signal, setStatus, app, state.current),
      );
      await save(result.content);
      if (result.issues.length)
        toast.warning(`Updated, but ${result.issues.length} automatic check${result.issues.length === 1 ? "" : "s"} did not pass.`, {
          description: `${result.issues[0] ?? ""} — the earlier version is in Version history.`.slice(0, 260),
          duration: 15000,
        });
      setPrompt("");
      setSheet(null);
      setError("");
    } catch (e) {
      toast.error(
        controller.signal.aborted
          ? "Update stopped. Your app is unchanged."
          : e instanceof Error
            ? e.message
            : "Update failed.",
      );
    } finally {
      clearTimeout(timer);
      abort.current = null;
      setBusy(false);
    }
  }
  const icon = "h-9 w-9 shrink-0 text-muted-foreground";
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-background text-foreground">
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-3 py-2 sm:px-5">
        <Button asChild variant="ghost" size="icon" className={icon} title="My Apps">
          <Link to="/apps" aria-label="My Apps">
            <ArrowLeft />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-medium">{app.title}</h1>
          <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
            {saved && <Check className="size-3" />}Data saved on this device
          </p>
        </div>
        <div className="flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon"
            className={icon}
            aria-label="Reload app"
            title="Reload app"
            onClick={refresh}
          >
            <RotateCcw />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={icon}
            aria-label="Edit app"
            title="Edit app"
            onClick={() => setSheet("edit")}
          >
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={icon}
            aria-label="App version history"
            title="Version history"
            onClick={async () => {
              setSheet("history");
              try {
                const result = await action({ data: { action: "versions", id } });
                setVersions(result.versions ?? []);
              } catch {
                toast.error("Could not load versions.");
              }
            }}
          >
            <History />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={icon}
            aria-label="Download app"
            title="Download app"
            onClick={() =>
              download(
                standaloneApp(app.content),
                `${app.title.replace(/[^\p{L}\p{N} _-]/gu, "") || "app"}.html`,
                "text/html",
              )
            }
          >
            <Download />
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label="Install app"
            onClick={async () => {
              if (install.current) {
                await install.current.prompt();
                await install.current.userChoice;
                install.current = null;
              } else setSheet("install");
            }}
          >
            <Smartphone />
            <span className="hidden sm:inline">Install</span>
          </Button>
        </div>
      </header>
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 border-b border-destructive/30 bg-destructive/10 px-4 py-3 text-sm"
        >
          <span className="min-w-0 flex-1 break-words">{error}</span>
          <Button
            variant="ghost"
            size="icon"
            className="size-7 shrink-0"
            title="Dismiss error"
            aria-label="Dismiss app error"
            onClick={() => setError("")}
          >
            <X />
          </Button>
        </div>
      )}
      <main className="relative min-h-0 flex-1">
        {!ready && (
          <div
            role="status"
            className="pointer-events-none absolute inset-0 z-10 grid place-content-center bg-background"
          >
            <Loader2 className="size-6 animate-spin text-primary" />
            <span className="sr-only">Opening app</span>
          </div>
        )}
        {document && (
          <iframe
            ref={frame}
            title={app.title}
            sandbox={APP_SANDBOX}
            referrerPolicy="no-referrer"
            srcDoc={document}
            className="block h-full w-full border-0"
            onLoad={() => setReady(true)}
          />
        )}
      </main>
      <Sheet
        open={sheet !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setSheet(null);
        }}
      >
        <SheetContent className="flex w-full flex-col gap-5 bg-background sm:max-w-lg">
          <SheetTitle className="pr-8 font-serif text-2xl">
            {sheet === "history"
              ? "Version history"
              : sheet === "install"
                ? "Install app"
                : "Update your app"}
          </SheetTitle>
          <SheetDescription>{app.title}</SheetDescription>
          {sheet === "edit" && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void revise();
                }}
                className="space-y-3"
              >
                <label htmlFor="app-change" className="text-sm">
                  What would you like to change?
                </label>
                <div className="flex items-end gap-2">
                  <textarea
                    id="app-change"
                    aria-label="App update prompt"
                    rows={3}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    disabled={busy}
                    className="min-w-0 flex-1 resize-none rounded-md border border-input bg-background p-3 text-sm outline-none focus:ring-1 focus:ring-ring"
                  />
                  <Button
                    type={busy ? "button" : "submit"}
                    size="icon"
                    disabled={!busy && !prompt.trim()}
                    aria-label={busy ? "Stop update" : "Update app"}
                    onClick={busy ? () => abort.current?.abort() : undefined}
                  >
                    {busy ? <Square /> : <ArrowUp />}
                  </Button>
                </div>
                {busy && (
                  <p role="status" className="flex items-center gap-2 text-sm text-primary">
                    <Loader2 className="size-4 animate-spin" />
                    {status}
                  </p>
                )}
              </form>
              <div className="flex min-h-0 flex-1 flex-col gap-3 border-t border-border pt-4">
                <label className="flex items-center gap-2 text-sm" htmlFor="app-source">
                  <Code2 className="size-4" />
                  Source
                </label>
                <textarea
                  id="app-source"
                  aria-label="App source editor"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  disabled={busy}
                  className="min-h-48 flex-1 resize-none rounded-md border border-input bg-muted/30 p-3 font-mono text-xs leading-5 outline-none focus:ring-1 focus:ring-ring"
                />
                <Button
                  disabled={busy || code === app.content}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await save(code);
                      setSheet(null);
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : "Could not save.");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <Save />
                  Save changes
                </Button>
              </div>
            </>
          )}
          {sheet === "history" && (
            <div className="min-h-0 flex-1 space-y-2 overflow-auto">
              {versions.length === 0 && (
                <p className="text-sm text-muted-foreground">No saved versions.</p>
              )}
              {versions.map((version, index) => (
                <div
                  key={version.id}
                  className="flex items-center gap-3 border-b border-border py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">Version {versions.length - index}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(version.created_at).toLocaleString()}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy || version.content === app.content}
                    onClick={async () => {
                      if (!confirm("Restore this version? Your app data will be kept.")) return;
                      setBusy(true);
                      try {
                        await save(version.content, version.title);
                        setSheet(null);
                      } catch {
                        toast.error("Could not restore.");
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Restore
                  </Button>
                </div>
              ))}
            </div>
          )}
          {sheet === "install" && (
            <div className="space-y-5">
              <Smartphone className="size-10 text-primary" />
              <p className="text-sm leading-6 text-muted-foreground">
                Open this app on the published AURA website. On iPhone, use Safari’s Share → Add to
                Home Screen. On Android or desktop, use the browser’s Install app option when
                available.
              </p>
              <Button
                variant="outline"
                onClick={() =>
                  download(
                    JSON.stringify(state.current, null, 2),
                    `${app.title}-data.json`,
                    "application/json",
                  )
                }
              >
                <Download />
                Download app data
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
