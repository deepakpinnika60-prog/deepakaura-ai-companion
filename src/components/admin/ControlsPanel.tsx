import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { getAdminSettings, saveAdminSettings } from "@/lib/admin.functions";
import { SEVERITIES, type AppSettings } from "@/lib/appSettings";

const LIMITS: [keyof AppSettings, string][] = [
  ["limit_chat", "Lite chat messages / day"],
  ["limit_image", "Images / day"],
  ["limit_file", "File analyses / day"],
  ["limit_video", "Videos / day"],
  ["limit_live", "AURA Live sessions / day"],
  ["limit_max", "MAX tasks / day"],
  ["limit_meeting", "Meeting joins / day"],
  ["limit_guest_chat", "Signed-out guest messages / day"],
  ["limit_tts", "Read-aloud requests / day"],
  ["limit_stt", "Voice-typing requests / day"],
  ["limit_assist", "Background helper calls / day (titles, memory, plugins)"],
];

const SWITCHES: [keyof AppSettings, string, string][] = [
  ["live_enabled", "AURA Live", "Turn off to pause real-time voice for everyone except admins."],
  ["app_builder_enabled", "App Builder (My Apps)", "Turn off to pause new app builds and updates. Saved apps keep working."],
  ["max_enabled", "MAX", "Turn off to stop new MAX tasks. Tasks already running finish or can be cancelled."],
  ["operator_enabled", "Web Operator", "Turn off to stop the cloud browser. Closing an open session still works."],
  ["images_enabled", "Picture creation", "Turn off to pause image generation for everyone."],
  ["videos_enabled", "Video creation", "Turn off to pause video generation for everyone."],
  ["skycloud_enabled", "Sky Cloud", "Turn off to stop new Sky Cloud sessions for everyone except admins."],
  ["bug_scan_enabled", "Automatic health checks", "Bug detector tests Live, chat, voice, email, pages and tasks every 30 minutes."],
  ["telegram_alerts", "Telegram error alerts", "New issues, issues that come back, and ongoing serious ones."],
];

export function ControlsPanel() {
  const get = useServerFn(getAdminSettings);
  const save = useServerFn(saveAdminSettings);
  const [s, setS] = useState<AppSettings | null>(null);
  const [saved, setSaved] = useState<AppSettings | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { get().then((v) => { setS(v); setSaved(v); }).catch((e) => setMsg(e instanceof Error ? e.message : "Couldn't load settings")); }, []);

  if (!s) return <p className="text-sm text-muted-foreground">{msg || "Loading controls…"}</p>;
  const dirty = JSON.stringify(s) !== JSON.stringify(saved);
  const set = <K extends keyof AppSettings>(k: K, v: AppSettings[K]) => setS({ ...s, [k]: v });

  const submit = async () => {
    setBusy(true);
    setMsg("");
    try { const v = await save({ data: s }); setS(v); setSaved(v); setMsg("Saved ✓ — takes effect within about 20 seconds."); }
    catch (e) { setMsg(e instanceof Error ? e.message : "Couldn't save"); }
    finally { setBusy(false); }
  };

  return (
    <section className="space-y-3">
      <div className="rounded-2xl border border-border p-4">
        <h2 className="mb-3 font-serif">Switches</h2>
        <ul className="space-y-2">
          {SWITCHES.map(([k, label, hint]) => (
            <li key={k} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl bg-muted/40 p-3">
              <div className="min-w-0"><div className="text-sm font-medium">{label}</div><div className="text-xs text-muted-foreground">{hint}</div></div>
              <button role="switch" aria-checked={!!s[k]} aria-label={label} onClick={() => set(k, !s[k] as never)}
                className={`relative h-6 w-11 shrink-0 rounded-full transition ${s[k] ? "bg-primary" : "bg-muted"}`}>
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-background transition-all ${s[k] ? "left-[22px]" : "left-0.5"}`} />
              </button>
            </li>
          ))}
          <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl bg-muted/40 p-3">
            <div className="min-w-0"><div className="text-sm font-medium">Alert me from severity</div><div className="text-xs text-muted-foreground">Lower-severity issues still appear in Bug Detector.</div></div>
            <select aria-label="Alert me from severity" value={s.alert_min_severity} onChange={(e) => set("alert_min_severity", e.target.value as AppSettings["alert_min_severity"])} className="rounded-lg border border-border bg-background px-2 py-1 text-sm">
              {SEVERITIES.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </li>
        </ul>
      </div>

      <div className="rounded-2xl border border-border p-4">
        <h2 className="mb-1 font-serif">Free plan limits</h2>
        <p className="mb-3 text-xs text-muted-foreground">Ultra and admins stay unlimited. The upgrade popup and usage screen show these numbers automatically.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {LIMITS.map(([k, label]) => (
            <label key={k} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl bg-muted/40 p-3 text-sm">
              <span className="min-w-0">{label}</span>
              <input type="number" min={0} max={100000} value={Number(s[k])} onChange={(e) => set(k, Math.max(0, Math.floor(Number(e.target.value) || 0)) as never)}
                className="w-24 rounded-lg border border-border bg-background px-2 py-1 text-right" />
            </label>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-border p-4">
        <h2 className="mb-1 font-serif">App Builder engines</h2>
        <p className="mb-2 text-xs text-muted-foreground">Gemini coding models, tried in this order, separated by commas (for example gemini-3-flash-preview, gemini-flash-latest). Leave empty to use the built-in list. Names that are not valid Gemini model names are dropped when you save. The App Builder tab shows which ones are answering.</p>
        <input aria-label="App Builder engines" value={s.coder_models} maxLength={400} onChange={(e) => set("coder_models", e.target.value)} placeholder="Built-in list"
          className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm outline-none" />
      </div>

      <div className="rounded-2xl border border-border p-4">
        <h2 className="mb-1 font-serif">Notice for all users</h2>
        <p className="mb-2 text-xs text-muted-foreground">Shown as a bar at the top of every screen. Leave empty to hide it.</p>
        <textarea value={s.maintenance_message} maxLength={300} onChange={(e) => set("maintenance_message", e.target.value)} rows={2} placeholder="e.g. AURA Live is under maintenance until 6 PM."
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none" />
      </div>

      <div className="sticky bottom-3 flex items-center gap-3 rounded-2xl border border-border bg-background/95 p-3 backdrop-blur">
        <span className="min-w-0 flex-1 text-xs text-muted-foreground">{msg || (dirty ? "Unsaved changes" : "All changes saved")}</span>
        {dirty && <button onClick={() => setS(saved)} className="text-xs underline text-muted-foreground">Undo</button>}
        <button onClick={submit} disabled={!dirty || busy} className="rounded-lg bg-primary px-4 py-1.5 text-sm text-primary-foreground disabled:opacity-50">{busy ? "Saving…" : "Save"}</button>
      </div>
    </section>
  );
}
