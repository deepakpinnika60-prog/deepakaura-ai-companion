import { useEffect, useRef, useState } from "react";
import { OperatorCard } from "@/components/OperatorCard";
import { closeOperator, operatorProfile, reduceOperator, runOperator, type OperatorView } from "@/lib/operatorClient";
import type { OpResume } from "@/lib/operatorCore";
import { supabase } from "@/integrations/supabase/client";

type RunInput = { sealed?: string; goal: string; resume?: OpResume; approve?: boolean; takeover?: boolean; grab?: boolean; steer?: string };

/** Runs an approved MAX web action right inside the task — same cloud browser, same safety stops as the home screen. */
export function MaxWebRun({ goal, onFinish, resume }: { goal: string; onFinish: (note: string) => void; resume?: { sealed: string; secret?: boolean } }) {
  const [view, setView] = useState<OperatorView>({ goal, steps: [], running: true });
  const viewRef = useRef(view);
  viewRef.current = view;
  const ctrlRef = useRef<AbortController | null>(null);
  const started = useRef(false);

  async function drive(input: RunInput) {
    ctrlRef.current?.abort("redirect");
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    setView((v) => ({ ...v, running: true, error: undefined }));
    const { data } = await supabase.auth.getUser();
    const u = data.user;
    const profile = operatorProfile(u ? { name: (u.user_metadata?.["full_name"] as string | undefined) ?? "", email: u.email ?? "" } : null);
    try {
      await runOperator({ ...input, profile }, (e) => setView((v) => reduceOperator(v, e)), ctrl.signal);
    } catch (err) {
      if (ctrl.signal.aborted) return;
      setView((v) => ({ ...v, running: false, error: err instanceof Error ? err.message : "Web task failed." }));
      return;
    }
    if (ctrl.signal.aborted) return;
    setView((v) => ({ ...v, running: false }));
    const v = viewRef.current;
    if (!v.handoff && !v.error) onFinish(v.url ? `Done on the web · ${v.url}` : "Done on the web");
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // A job MAX paused keeps its browser: continue the same page (approve the final button, or hand over for OTP).
    if (resume) void drive({ goal, sealed: resume.sealed, ...(resume.secret ? { takeover: true } : {}) });
    else void drive({ goal });
    return () => { ctrlRef.current?.abort("redirect"); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resumeWith = (extra: Omit<RunInput, "goal" | "resume">, r?: OpResume) => { if (r) void drive({ goal, resume: r, ...extra }); };
  return (
    <div className="mt-3">
      <OperatorCard
        view={view}
        onStop={() => { const live = viewRef.current.checkpoint; ctrlRef.current?.abort(); if (live) void closeOperator(live); setView((v) => ({ ...v, running: false, stopped: true })); }}
        onApprove={() => resumeWith({ approve: true }, viewRef.current.handoff?.resume)}
        onDecline={() => { const r = viewRef.current.handoff?.resume; if (r) void closeOperator(r); setView((v) => ({ ...v, handoff: undefined, running: false, stopped: true })); }}
        onTakeoverDone={() => resumeWith({ takeover: true }, viewRef.current.handoff?.resume)}
        onGrab={() => resumeWith({ grab: true }, viewRef.current.checkpoint)}
        onSteer={(text) => resumeWith({ steer: text }, viewRef.current.checkpoint)}
      />
    </div>
  );
}
