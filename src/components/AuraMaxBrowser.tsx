import { useEffect, useState } from "react";
import { ArrowRight, Globe, LockKeyhole, MousePointer2, ShieldCheck } from "lucide-react";
import { Button } from "./ui/button";
import { MaxWebRun } from "./MaxWebRun";

/** Stays mounted across MAX tabs so navigation never silently discards a live browser checkpoint. */
export function AuraMaxBrowser({
  signedIn,
  initialGoal,
}: {
  signedIn: boolean;
  initialGoal: string;
}) {
  const [goal, setGoal] = useState(initialGoal);
  const [run, setRun] = useState<string>();
  const [finished, setFinished] = useState("");
  useEffect(() => {
    if (!run) setGoal(initialGoal);
  }, [initialGoal, run]);
  return (
    <section className="mx-browser">
      <div className="mx-section-heading">
        <div>
          <span className="mx-eyebrow">THE WEB, WITH YOUR OVERSIGHT</span>
          <h1>Your browser workspace.</h1>
          <p>Research a website. Watch each step. Take control when you need to.</p>
        </div>
        <Globe size={34} />
      </div>
      <div className="mx-browser-safety">
        <span>
          <MousePointer2 size={18} />
          <strong>You stay in control</strong>
          <small>Take control, redirect or stop from the live browser card.</small>
        </span>
        <span>
          <ShieldCheck size={18} />
          <strong>Review important actions</strong>
          <small>Orders, payments and sensitive submissions keep their safety stops.</small>
        </span>
        <span>
          <LockKeyhole size={18} />
          <strong>Sign in on the service</strong>
          <small>Use the browser takeover for passwords and OTPs, never the chat box.</small>
        </span>
      </div>
      {!run ? (
        <form
          className="mx-browser-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (signedIn && goal.trim().length >= 10) setRun(goal.trim());
          }}
        >
          <label className="mx-field">
            What should MAX do on the web?
            <textarea
              aria-label="Browser task for MAX"
              value={goal}
              maxLength={600}
              rows={4}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Find a restaurant, compare prices, or research a website…"
            />
          </label>
          <Button type="submit" disabled={!signedIn || goal.trim().length < 10}>
            Start browser task
            <ArrowRight size={16} />
          </Button>
          <p className="mx-footnote">
            Browser automation uses the existing AURA Ultra account checks. Live viewing requires
            the configured browser service; otherwise the operator reads web pages only. Opening
            this screen does not start a provider call.
          </p>
          {!signedIn && (
            <p role="status" className="mx-connector-notice">
              A verified account is required to start browser tasks. The website password is not an
              account login.
            </p>
          )}
        </form>
      ) : (
        <>
          <MaxWebRun goal={run} onFinish={setFinished} />
          {finished && (
            <p role="status" className="mx-connector-notice">
              {finished}
            </p>
          )}
        </>
      )}
      <p className="mx-footnote mx-browser-boundary">
        This is MAX's existing supervised web operator, not a persistent personal desktop or a new
        password vault. Switching MAX tabs keeps this workspace open.
      </p>
    </section>
  );
}
