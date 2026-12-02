import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { AuraLogo, AuraWordmark } from "@/components/AuraMark";
import { ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck, User, UserPlus } from "lucide-react";

type Mode = "signin" | "signup" | "forgot-email" | "otp" | "new-key" | "confirm";

async function otpApi(body: Record<string, string>) {
  const res = await fetch("/api/auth-otp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

export function JarvisLogin({ initialMode = "signin" }: { initialMode?: "signin" | "signup" } = {}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mode, setMode] = useState<Mode>(initialMode);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [booted, setBooted] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const emailRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    // A reload always drops out of an in-flight recovery.
    try {
      if (sessionStorage.getItem("jarvis.recovery") === "1") {
        sessionStorage.removeItem("jarvis.recovery");
        void supabase.auth.signOut();
      }
    } catch { /* noop */ }
    const t = window.setTimeout(() => setBooted(true), 60);
    return () => window.clearTimeout(t);
  }, []);

  const resetTransientState = () => {
    setError(null);
    setInfo(null);
  };

  const handleGoogle = async () => {
    resetTransientState();
    setLoading(true);
    try {
      const host = window.location.hostname;
      const onLovableHost = host.endsWith(".lovable.app") || host.endsWith(".lovableproject.com") || host === "localhost";
      if (onLovableHost) {
        const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
        if (result.error) throw result.error;
      } else {
        // Custom domain (auramax.space via Cloudflare) is not on the managed broker's list — go straight to the backend.
        const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
        if (error) throw error;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Google sign-in failed. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const abortRecovery = () => {
    try { sessionStorage.removeItem("jarvis.recovery"); } catch { /* noop */ }
    void supabase.auth.signOut();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetTransientState();
    setLoading(true);
    try {
      if (mode === "forgot-email") {
        if (!email.trim()) throw new Error("Enter your email ID.");
        const r = await otpApi({ action: "send", email: email.trim() });
        try { sessionStorage.setItem("aura.otpTicket", r.ticket); } catch { /* noop */ }
        setOtp("");
        setMode("otp");
        setInfo("A 6-DIGIT CODE WAS SENT TO YOUR E-MAIL.");
      } else if (mode === "otp") {
        const code = otp.replace(/\D/g, "");
        if (code.length !== 6) throw new Error("Enter the 6-digit code.");
        const r = await otpApi({ action: "verify", email: email.trim(), code, ticket: sessionStorage.getItem("aura.otpTicket") ?? "" });
        try { sessionStorage.setItem("aura.resetTicket", r.resetTicket); } catch { /* noop */ }
        setPassword("");
        setConfirmPassword("");
        setMode("new-key");
        setInfo("CODE VERIFIED. SET A NEW PASSWORD.");
      } else if (mode === "new-key") {
        if (password.length < 6) throw new Error("Password must be at least 6 characters.");
        if (password !== confirmPassword) throw new Error("Passwords do not match.");
        await otpApi({ action: "reset", email: email.trim(), password, ticket: sessionStorage.getItem("aura.resetTicket") ?? "" });
        try { sessionStorage.removeItem("aura.otpTicket"); sessionStorage.removeItem("aura.resetTicket"); } catch { /* noop */ }
        setInfo("PASSWORD UPDATED. WELCOME BACK.");
        const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (err) throw err;


      } else if (mode === "confirm") {
        const code = otp.replace(/\D/g, "");
        if (code.length !== 6) throw new Error("Enter the 6-digit code from your e-mail.");
        await otpApi({ action: "signup", email: email.trim(), password, code, ticket: sessionStorage.getItem("aura.signupTicket") ?? "" });
        try { sessionStorage.removeItem("aura.signupTicket"); } catch { /* noop */ }
        const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (err) throw err;
        setInfo("ACCOUNT VERIFIED. WELCOME.");
      } else if (mode === "signup") {
        if (!email.trim() || !password.trim()) throw new Error("Credentials required.");
        if (password.length < 6) throw new Error("Password must be at least 6 characters.");
        const r = await otpApi({ action: "signup-send", email: email.trim() });
        try { sessionStorage.setItem("aura.signupTicket", r.ticket); } catch { /* noop */ }
        setOtp("");
        setMode("confirm");
        setInfo("A 6-DIGIT CODE WAS SENT TO YOUR E-MAIL.");

      } else {
        if (!email.trim() || !password.trim()) throw new Error("Credentials required.");
        const { error: err } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (err) throw err;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Authentication failed.";
      setError(msg);
    }
    setLoading(false);
  };

  const submitLabel = loading
    ? "Please wait…"
    : mode === "signup"
      ? "Create account"
      : mode === "forgot-email"
        ? "Send code"
        : mode === "otp"
          ? "Verify code"
          : mode === "confirm"
            ? "Verify email"
            : mode === "new-key"
              ? "Set new password"
              : "Continue";

  const heading =
    mode === "signup"
      ? "Create a New Account"
      : mode === "forgot-email"
        ? "Password Recovery"
        : mode === "otp"
          ? "Verify Code"
          : mode === "new-key"
            ? "New Password"
            : mode === "confirm"
              ? "Activate Operator"
              : "Welcome Back";

  const subheading =
    mode === "signup"
      ? "Register a new secure identity"
      : mode === "forgot-email"
        ? "We'll transmit an 8-digit access code"
        : mode === "otp"
          ? "Enter the 8-digit access code"
          : mode === "new-key"
            ? "Set and confirm your new password"
            : mode === "confirm"
              ? "Enter the code sent to your e-mail"
              : "Secure login to continue";

  const fieldWrap =
    "flex items-center gap-4 rounded-xl border border-border bg-card px-4 py-3 transition focus-within:border-primary/70 focus-within:shadow-[0_0_0_4px_color-mix(in_oklab,var(--primary)_15%,transparent)]";
  const fieldInput =
    "w-full bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground/60 disabled:opacity-50";

  return (
    <div className="grid min-h-screen w-full bg-background text-foreground lg:grid-cols-[1.15fr_1fr]">
      {/* Brand panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-border p-12 lg:flex">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -left-32 -top-32 h-[520px] w-[520px] rounded-full blur-3xl" style={{ background: "radial-gradient(circle, color-mix(in oklab, var(--primary) 38%, transparent), transparent 65%)" }} />
          <div className="absolute -bottom-40 right-[-120px] h-[460px] w-[460px] rounded-full blur-3xl" style={{ background: "radial-gradient(circle, color-mix(in oklab, var(--primary) 20%, transparent), transparent 65%)" }} />
          <div className="absolute inset-0 opacity-[0.25]" style={{ backgroundImage: "radial-gradient(var(--border) 1px, transparent 1px)", backgroundSize: "22px 22px" }} />
        </div>

        <div className="relative flex items-center gap-3">
          <AuraLogo size={36} />
          <AuraWordmark size="text-[22px]" />
        </div>

        <div className="relative max-w-md">
          <h2 className="font-serif text-6xl leading-[1.02] tracking-tight">
            Think faster.<br /><span className="italic text-primary">Build further.</span>
          </h2>
          <p className="mt-5 text-[15px] leading-relaxed text-muted-foreground">
            Your personal AI that remembers context, writes code, speaks with you and gets real work done.
          </p>

          <div className="mt-10 space-y-3">
            <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground shadow-lg">
              Plan my product launch for next week
            </div>
            <div className="w-fit max-w-[90%] rounded-2xl rounded-bl-md border border-border bg-card/80 px-4 py-3 text-sm leading-relaxed backdrop-blur">
              <div className="mb-1.5 flex items-center gap-2 text-xs text-muted-foreground"><AuraLogo size={16} /> AURA</div>
              Here's a 5-day plan with tasks, owners and a launch checklist. Want me to draft the announcement too?
            </div>
          </div>
        </div>

        <div className="relative flex items-center gap-8 text-xs text-muted-foreground">
          <div><div className="font-serif text-2xl text-foreground">10+</div>AI models</div>
          <div><div className="font-serif text-2xl text-foreground">Voice</div>& memory</div>
          <div className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-primary" /> Private & encrypted</div>
        </div>
      </aside>

    <div className="auth-light relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-background px-5 py-10 text-foreground">
      <div
        className={`relative z-10 w-full max-w-[380px] transition-all duration-700 ${
          booted ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
        }`}
      >
        {/* Brand */}
        <div className="flex flex-col items-center">
          <AuraLogo size={44} />
        </div>

        {/* Card */}
        <div className="relative mt-8 text-center">
          <h1 className="font-serif text-4xl leading-tight tracking-tight">
            {mode === "signin" ? (
              <>Sign in to AURA</>
            ) : mode === "signup" ? (
              <>Create your account</>
            ) : (
              <>{heading.split(" ").slice(0, -1).join(" ")} <em className="not-italic">{heading.split(" ").slice(-1)}</em></>
            )}
          </h1>
          <p className="mt-2 text-base text-muted-foreground">
            {mode === "signin" ? "Enter your email and password to continue." : mode === "signup" ? "Start with AURA for free." : subheading}
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-3 text-left">
            {mode !== "new-key" && (
              <div>
                <label className="sr-only">
                  Email ID
                </label>
                <div className={fieldWrap}>
                  <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <input
                    ref={emailRef}
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    className={fieldInput}
                    disabled={loading || mode === "otp" || mode === "confirm"}
                  />
                </div>
              </div>
            )}

            {(mode === "signin" || mode === "signup" || mode === "new-key") && (
              <div>
                <label className="sr-only">
                  {mode === "new-key" ? "New Password" : "Password"}
                </label>
                <div className={fieldWrap}>
                  <Lock className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <input
                    type={showKey ? "text" : "password"}
                    autoComplete={mode === "signin" ? "current-password" : "new-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === "new-key" ? "New password" : "Password"}
                    className={fieldInput}
                    disabled={loading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    aria-label={showKey ? "Hide password" : "Show password"}
                    className="shrink-0 text-muted-foreground transition hover:text-[color:var(--aura-lav)]"
                  >
                    {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {mode === "signin" && (
                  <div className="mt-2 text-right">
                    <button
                      type="button"
                      onClick={() => { resetTransientState(); setMode("forgot-email"); }}
                      className="text-sm text-primary transition hover:brightness-125"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}
              </div>
            )}

            {mode === "new-key" && (
              <div>
                <label className="sr-only">
                  Confirm New Password
                </label>
                <div className={fieldWrap}>
                  <Lock className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <input
                    type={showKey ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className={fieldInput}
                    disabled={loading}
                  />
                </div>
              </div>
            )}

            {(mode === "otp" || mode === "confirm") && (
              <div>
                <label className="sr-only">
                  Access Code
                </label>
                <div className={fieldWrap}>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="000000"
                    className={`${fieldInput} text-center text-lg tracking-[0.5em]`}
                    disabled={loading}
                  />
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-[color:var(--jarvis-red)]/50 bg-[color:var(--jarvis-red)]/10 px-3 py-2 text-center text-xs text-[color:var(--jarvis-red)]">
                {error}
              </div>
            )}
            {info && !error && (
              <div className="rounded-xl border border-[color:var(--aura-lav)]/40 bg-[color:var(--aura-lav)]/10 px-3 py-2 text-center text-xs text-[color:var(--aura-lav)]">
                {info}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-foreground py-3 text-[15px] font-medium text-background transition hover:opacity-90 active:scale-[0.99] disabled:opacity-50"
            >
              <span className="relative z-10">{submitLabel}</span>
              
              {loading && (
                <span
                  className="absolute inset-y-0 left-0 w-1/2 animate-jarvis-search-bar"
                  style={{ background: "linear-gradient(90deg, transparent, oklch(1 0 0 / 0.25), transparent)" }}
                />
              )}
            </button>

            {(mode === "signin" || mode === "signup") && (
              <>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" />
                </div>
                <button
                  type="button"
                  onClick={handleGoogle}
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-[10px] rounded-xl border border-[#747775] bg-white px-3 py-3 text-[14px] font-medium leading-5 text-[#1F1F1F] transition hover:bg-[#F7F7F7] disabled:opacity-50"
                >
                  <svg aria-hidden="true" width="18" height="18" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
                  {mode === "signup" ? "Sign up with Google" : "Sign in with Google"}
                </button>
              </>
            )}

            {mode === "confirm" ? (
              <button
                type="button"
                onClick={() => { resetTransientState(); setOtp(""); setMode("signin"); }}
                className="w-full rounded-xl border border-border bg-card py-3 text-[15px] text-foreground transition hover:bg-muted"
              >
                Return to <span className="text-primary">Sign In</span>
              </button>
            ) : mode === "forgot-email" || mode === "otp" || mode === "new-key" ? (
              <button
                type="button"
                onClick={() => { resetTransientState(); abortRecovery(); setOtp(""); setPassword(""); setConfirmPassword(""); setMode("signin"); }}
                className="w-full rounded-xl border border-border bg-card py-3 text-[15px] text-foreground transition hover:bg-muted"
              >
                Return to <span className="text-primary">Sign In</span>
              </button>
            ) : (
              <p className="pt-2 text-center text-sm text-muted-foreground">
                {mode === "signin" ? "Don't have an account? " : "Already have an account? "}
                <button type="button" onClick={() => { resetTransientState(); setPassword(""); setMode(mode === "signin" ? "signup" : "signin"); }} className="font-medium text-primary hover:underline">
                  {mode === "signin" ? "Sign up" : "Sign in"}
                </button>
              </p>
            )}
          </form>

          <p className="mt-8 text-xs text-muted-foreground">
            By continuing, you agree to AURA's Terms and Privacy Policy.
          </p>
        </div>
      </div>
    </div>
    </div>
  );
}
