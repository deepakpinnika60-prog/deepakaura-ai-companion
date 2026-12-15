import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { workspaceAction } from "@/lib/workspace.functions";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Download, Trash2, Brain, HardDrive, Loader2, X, EyeOff, Sparkles } from "lucide-react";
import {
  clearMemories,
  deleteAllChats,
  deleteAllFiles,
  exportAllData,
} from "@/lib/auraCloud";

const IMPROVE_KEY = "jarvis.improveModel";

type Section = "privacy" | "data" | "all";

/**
 * Data controls in ChatGPT style: privacy switches (temporary chat, help
 * improve AURA) and data actions (export, clear memory, delete files/chats).
 * `section` lets Settings show just the part each page needs.
 */
export function DataControlsPanel({
  section = "all",
  incognito,
  setIncognito,
  chatCount,
  onClearHistory,
}: {
  section?: Section;
  incognito: boolean;
  setIncognito: (v: boolean) => void;
  chatCount?: number;
  onClearHistory?: () => void;
}) {
  // Off until the user switches it on; the server keeps the real record, this key only mirrors it.
  const [improve, setImprove] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const consent = useServerFn(workspaceAction);
  const mirror = (on: boolean) => { try { localStorage.setItem(IMPROVE_KEY, on ? "1" : "0"); } catch { /* noop */ } };

  useEffect(() => {
    let alive = true;
    void consent({ data: { action: "consent" } })
      .then((r) => { if (alive && "learningConsent" in r) { setImprove(r.learningConsent === true); mirror(r.learningConsent === true); } })
      .catch(() => { if (alive) { setImprove(false); mirror(false); } });
    return () => { alive = false; };
  }, [consent]);

  const toggleImprove = (v: boolean) => {
    const before = improve;
    setImprove(v);
    void consent({ data: { action: "setConsent", granted: v } })
      .then((r) => { const on = "learningConsent" in r && r.learningConsent === true; setImprove(on); mirror(on); toast.success(on ? "Thanks — answers you rate can now help improve AURA." : "Turned off. Your answers will not be used."); })
      .catch(() => { setImprove(before); toast.error("Sign in to change this setting."); });
  };

  const run = async (key: string, fn: () => Promise<void>, done: string) => {
    setBusy(key);
    try {
      await fn();
      toast.success(done);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
      setConfirming(null);
    }
  };

  const doExport = () =>
    run(
      "export",
      async () => {
        const data = await exportAllData();
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `aura-data-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      "Your data was downloaded.",
    );

  const actions: {
    key: string;
    label: string;
    hint: string;
    Icon: typeof Download;
    confirmText?: string;
    danger?: boolean;
    go: () => Promise<void>;
  }[] = [
    {
      key: "export",
      label: "Export data",
      hint: "Download your chats, memories and file list",
      Icon: Download,
      go: doExport,
    },
    {
      key: "memory",
      label: "Clear memory",
      hint: "Forget everything AURA has learned about you",
      Icon: Brain,
      confirmText: "Clear all memories?",
      go: () => run("memory", clearMemories, "Memory cleared."),
    },
    {
      key: "files",
      label: "Delete all files",
      hint: "Remove every uploaded file and created image",
      Icon: HardDrive,
      confirmText: "Delete every file?",
      go: () => run("files", deleteAllFiles, "All files deleted."),
    },
    {
      key: "chats",
      label: "Delete all chats",
      hint: chatCount !== undefined ? `${chatCount} chat${chatCount === 1 ? "" : "s"} on this account` : "Permanently remove every conversation",
      Icon: Trash2,
      danger: true,
      confirmText: "Delete all chats?",
      go: () =>
        run(
          "chats",
          async () => {
            await deleteAllChats();
            try {
              localStorage.removeItem("jarvis.history");
            } catch {
              /* noop */
            }
            onClearHistory?.();
          },
          "All chats deleted.",
        ),
    },
  ];

  return (
    <div className="space-y-3">
      {section !== "data" && (
        <div className="overflow-hidden rounded-2xl bg-muted/30 divide-y divide-border/30">
          <ToggleRow Icon={EyeOff} label="Temporary chat" desc="New chats won't be saved to history or memory"
            checked={incognito} onChange={setIncognito} />
          <ToggleRow Icon={Sparkles} label="Improve AURA for everyone" desc="Off by default. When on, answers you rate (personal details removed, never temporary chats) may be reviewed to improve AURA. Turn off anytime."
            checked={improve} onChange={toggleImprove} />
        </div>
      )}

      {section !== "privacy" && (
        <div className="overflow-hidden rounded-2xl bg-muted/30 divide-y divide-border/30">
          {actions.map(({ key, label, hint, Icon, confirmText, danger, go }) =>
            confirming === key ? (
              <div key={key} className="flex items-center gap-2 px-4 py-3">
                <span className="flex-1 text-sm text-foreground">{confirmText}</span>
                <button type="button" onClick={() => setConfirming(null)} disabled={busy !== null}
                  className="rounded-full bg-muted/60 px-3 py-1 text-xs text-foreground">Cancel</button>
                <button type="button" onClick={() => void go()} disabled={busy !== null}
                  className="flex items-center gap-1.5 rounded-full bg-[color:var(--jarvis-red)] px-3 py-1 text-xs font-medium text-background disabled:opacity-60">
                  {busy === key && <Loader2 className="h-3 w-3 animate-spin" />}
                  Confirm
                </button>
              </div>
            ) : (
              <button
                key={key}
                type="button"
                disabled={busy !== null}
                onClick={() => (confirmText ? setConfirming(key) : void go())}
                className={`flex w-full items-center gap-3.5 px-4 py-3 text-left transition disabled:opacity-60 ${
                  danger ? "hover:bg-[color:var(--jarvis-red)]/10" : "hover:bg-muted/50"
                }`}
              >
                <Icon className={`h-[18px] w-[18px] shrink-0 ${danger ? "text-[color:var(--jarvis-red)]" : "text-muted-foreground"}`} />
                <div className="min-w-0 flex-1">
                  <div className={`text-sm ${danger ? "text-[color:var(--jarvis-red)]" : "text-foreground"}`}>{label}</div>
                  <div className="truncate text-xs text-muted-foreground">{hint}</div>
                </div>
                {busy === key && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}

function ToggleRow({ Icon, label, desc, checked, onChange }: {
  Icon: typeof Download; label: string; desc: string; checked: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-3.5 px-4 py-3">
      <Icon className="h-[18px] w-[18px] shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <div className="text-sm text-foreground">{label}</div>
        <div className="text-xs text-muted-foreground">{desc}</div>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </div>
  );
}

export function AuraDataControls({
  open,
  onOpenChange,
  incognito,
  setIncognito,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  incognito: boolean;
  setIncognito: (v: boolean) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="flex max-h-[88vh] flex-col rounded-t-3xl border-t border-border/40 bg-[oklch(0.13_0.006_265/0.98)] p-0 backdrop-blur-xl [&>button:first-of-type]:hidden"
      >
        <div className="relative mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/30" />
        <SheetHeader className="shrink-0 px-5 pb-3 pt-3 text-left">
          <div className="flex items-center gap-2">
            <SheetTitle className="flex-1 text-lg font-semibold text-foreground">Data controls</SheetTitle>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close data controls"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-muted/40 text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <SheetDescription className="text-xs text-muted-foreground">Manage what AURA keeps, exports and forgets.</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-6">
          <DataControlsPanel incognito={incognito} setIncognito={setIncognito} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
