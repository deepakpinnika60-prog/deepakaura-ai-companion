import { useServerFn } from "@tanstack/react-start";
import { listAdminPayments, reviewAdminPayment } from "@/lib/admin.functions";
import { submitPaymentRequest } from "@/lib/payment.functions";
import { useEffect, useState } from "react";
import { BookOpen, Bot, Brain, Check, Copy, Crown, Globe, Image as ImageIcon, Mail, ShieldCheck, Sparkles, Video, X, Zap } from "lucide-react";
import { usePublicConfig } from "@/hooks/usePublicConfig";
import type { PublicConfig } from "@/lib/appSettings";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import qrUltra from "@/assets/qr-a.jpg";

export const UPI_ID = "8106727043@superyes";
const UPI_NAME = "AURA AI";

export const AURA_PLANS = {
  "AURA Ultra": {
    price: 400,
    plan: "ultra",
    label: "Advanced reasoning and research",
    features: [
      { icon: "max", title: "MAX, unlimited", text: "Give a big task, close the app — get the finished report, charts and files." },
      { icon: "meet", title: "AURA Meetings, unlimited", text: "Joins Google Meet, Zoom or Teams: live notes, @AURA answers, action items." },
      { icon: "web", title: "Web Operator", text: "AURA works on real websites — research, forms and price watches." },
      { icon: "mail", title: "Gmail, Calendar & Drive", text: "Morning brief, inbox summary and reply drafts from your own account." },
      { icon: "brain", title: "Deep reasoning & coding brain", text: "Harder questions, longer thinking, a dedicated coding model." },
      { icon: "book", title: "Whole books & long papers", text: "Very long documents read in one go, with exact page answers." },
      { icon: "image", title: "Unlimited images & files", text: "Images, PDF, Word, PPT and Excel with no daily limit." },
      { icon: "zap", title: "Routines & price watches", text: "AURA checks sites for you on a schedule and alerts you when something changes." },
    ],
  },
} as const;

export type PaidModel = keyof typeof AURA_PLANS;

const ICONS = { max: Bot, meet: Video, web: Globe, mail: Mail, brain: Brain, book: BookOpen, image: ImageIcon, zap: Zap } as const;

/** Free vs Ultra, read from the owner's live limits so the popup never disagrees with the server. */
function compareRows(c: PublicConfig): [string, string, string][] {
  return [
    ["MAX tasks", `${c.limit_max} a day`, "Unlimited"],
    ["Meetings", `${c.limit_meeting} a day`, "Unlimited"],
    ["AURA Live", `${c.limit_live} sessions a day`, "Unlimited"],
    ["Chat messages", `${c.limit_chat} a day`, "Unlimited"],
    ["Videos", `${c.limit_video} a day`, "More"],
    ["Images", `${c.limit_image} a day`, "Unlimited"],
    ["File analysis", `${c.limit_file} a day`, "Unlimited"],
    ["Web Operator", "—", "Included"],
  ];
}

type PayReq = { id: string; email: string | null; plan: string; amount: number; utr_number: string; status: string; created_at: string };

export function upiLink(amount: number, plan: string) {
  return `upi://pay?pa=${UPI_ID}&pn=${encodeURIComponent(UPI_NAME)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`AURA ${plan}`)}`;
}

export function AuraUpgradeModal({
  open, initial, onOpenChange, onApproved, reason,
}: {
  open: boolean;
  /** Why the popup opened, e.g. "You've used today's 3 free MAX tasks." */
  reason?: string;
  initial: PaidModel;
  onOpenChange: (v: boolean) => void;
  onApproved?: () => void;
  onSubscribe?: (m: PaidModel) => void;
}) {
  const limits = usePublicConfig();
  const [tab, setTab] = useState<PaidModel>(initial);
  const [step, setStep] = useState<"plan" | "pay" | "admin">("plan");
  const [utr, setUtr] = useState("");
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<PayReq[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [pending, setPending] = useState<PayReq[]>([]);
  const plan = AURA_PLANS[tab];
  const listPay = useServerFn(listAdminPayments);
  const reviewPay = useServerFn(reviewAdminPayment);

  const load = async () => {
    const { data: s } = await supabase.auth.getSession();
    const uid = s.session?.user.id;
    if (!uid) return;
    const { data: admin } = await supabase.rpc("has_role", { _user_id: uid, _role: "admin" });
    const owner = (s.session?.user.email ?? "").toLowerCase() === "justdeepak000@gmail.com";
    setIsAdmin(!!admin || owner);
    const { data } = await supabase.from("aura_payment_requests")
      .select("id,email,plan,amount,utr_number,status,created_at").order("created_at", { ascending: false }).limit(50);
    const rows = (data ?? []) as PayReq[];
    setMine(rows.filter((r) => r.email === s.session?.user.email));
    if (owner) { try { setPending((await listPay()) as PayReq[]); } catch { setPending([]); } }
    else setPending(rows.filter((r) => r.status === "pending"));
  };

  useEffect(() => { if (open) { setTab(initial); setStep("plan"); setUtr(""); void load(); } }, [open, initial]);

  const myPending = mine.find((r) => r.plan === plan.plan && r.status === "pending");

  const submit = async () => {
    if (!/^\d{12}$/.test(utr)) { toast.error("12-digit UTR number enter చేయండి"); return; }
    setBusy(true);
    const { data: s } = await supabase.auth.getSession();
    const u = s.session?.user;
    if (!u) { setBusy(false); toast.error("Please sign in first"); return; }
    let res: { ok: boolean; code: string };
    try { res = await submitPaymentRequest({ data: { plan: plan.plan, amount: plan.price, utr } }); }
    catch { res = { ok: false, code: "error" }; }
    setBusy(false);
    if (!res.ok) {
      toast.error(res.code === "23505" ? "ఈ UTR ఇప్పటికే వాడబడింది" : "Submit failed. Try again.");
      return;
    }
    toast.success("Payment submitted — verification తర్వాత ప్లాన్ అన్‌లాక్ అవుతుంది");
    setUtr("");
    void load();
  };

  const review = async (id: string, approve: boolean) => {
    try { await reviewPay({ data: { id, approve } }); } catch { toast.error("Action failed"); return; }
    toast.success(approve ? "Approved — plan activated for 30 days" : "Rejected");
    void load();
    onApproved?.();
  };

  const copy = (t: string) => { void navigator.clipboard?.writeText(t); toast.success("Copied"); };
  const qr = qrUltra;
  // Warm both QR images as soon as the dialog opens so the pay step shows instantly.
  useEffect(() => { if (open) for (const src of [qrUltra]) { const i = new Image(); i.src = src; } }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`aura-upgrade max-h-[92vh] overflow-y-auto border-aura/25 p-0 ${step === "plan" ? "max-w-[min(94vw,880px)]" : "max-w-sm"} [&>button:last-child]:hidden`}>
        <button type="button" aria-label="Close" onClick={() => onOpenChange(false)} className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-border/70 bg-background/70 text-muted-foreground backdrop-blur transition hover:text-foreground"><X className="h-4 w-4" /></button>
        {step !== "plan" && (
          <div className="p-5 pb-3">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl font-normal">{step === "admin" ? "Payment Approvals" : <>Pay for <span className="text-aura">Ultra</span></>}</DialogTitle>
              <DialogDescription>{step === "admin" ? "Verify UTR in your UPI app, then approve." : `₹${plan.price} / month · scan or tap Pay with UPI, then enter the UTR.`}</DialogDescription>
            </DialogHeader>
          </div>
        )}

        {step === "plan" && (
          <div className="grid md:grid-cols-[minmax(0,300px)_1fr]">
            {/* Left: the offer */}
            <div className="aura-upgrade-hero relative flex flex-col overflow-hidden border-b border-aura/20 p-6 md:border-b-0 md:border-r md:p-7">
              <div className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full bg-aura/25 blur-3xl" />
              <div className="relative">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-aura/40 bg-aura/10 px-2.5 py-1 font-hud text-[9px] tracking-[0.28em] text-aura"><Crown className="h-3 w-3" />AURA ULTRA</span>
                <DialogHeader className="mt-5 space-y-0 text-left">
                  <DialogTitle className="font-serif text-[34px] font-normal leading-[1.05] tracking-tight">Do more<br />with <span className="text-aura">AURA.</span></DialogTitle>
                  <DialogDescription className="mt-3 text-[13px] leading-relaxed">Everything in AURA, without daily limits — plus the agent features that do the work for you.</DialogDescription>
                </DialogHeader>
                {reason && <p className="mt-4 rounded-xl border border-aura/30 bg-aura/10 px-3 py-2.5 text-[12.5px] leading-snug text-foreground">{reason}</p>}
                <div className="mt-6 flex items-baseline gap-1.5">
                  <span className="font-serif text-5xl">₹{plan.price}</span>
                  <span className="text-sm text-muted-foreground">/ month</span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">About ₹13 a day · pay by UPI · 30 days</p>
              </div>
              <div className="relative mt-6 space-y-2 md:mt-auto md:pt-6">
                {myPending ? (
                  <p className="rounded-xl border border-border p-3 text-center text-[12.5px] text-muted-foreground">⏳ Payment under review (UTR {myPending.utr_number}). Verify అయిన వెంటనే అన్‌లాక్ అవుతుంది.</p>
                ) : (
                  <button type="button" onClick={() => setStep("pay")}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-primary py-3 text-sm font-medium text-primary-foreground shadow-[0_10px_30px_-12px_var(--aura-lav)] transition hover:opacity-90">
                    <Sparkles className="h-4 w-4" />Upgrade for ₹{plan.price}
                  </button>
                )}
                <button type="button" onClick={() => onOpenChange(false)} className="w-full py-1.5 text-xs text-muted-foreground hover:text-foreground">Maybe later</button>
                {isAdmin && (
                  <button type="button" onClick={() => setStep("admin")}
                    className="flex w-full items-center justify-center gap-2 rounded-full border border-border py-2 text-xs">
                    <ShieldCheck className="h-4 w-4" /> Payment Approvals ({pending.length})
                  </button>
                )}
              </div>
            </div>

            {/* Right: what you get */}
            <div className="p-6 md:p-7">
              <p className="font-hud text-[9px] tracking-[0.3em] text-muted-foreground">WHAT YOU GET</p>
              <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {plan.features.map((f) => {
                  const Icon = ICONS[f.icon];
                  return (
                    <li key={f.title} className="flex gap-3 rounded-2xl border border-border/70 bg-card/60 p-3.5 transition hover:border-aura/40">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-aura/12 text-aura"><Icon className="h-[18px] w-[18px]" strokeWidth={1.6} /></span>
                      <span className="min-w-0">
                        <span className="block text-[13.5px] font-medium leading-tight text-foreground">{f.title}</span>
                        <span className="mt-1 block text-[11.5px] leading-snug text-muted-foreground">{f.text}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-5 overflow-hidden rounded-2xl border border-border/70">
                <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 bg-foreground/[0.03] px-4 py-2 font-hud text-[9px] tracking-[0.25em] text-muted-foreground">
                  <span>FEATURE</span><span className="w-20 text-right">FREE</span><span className="w-20 text-right text-aura">ULTRA</span>
                </div>
                {compareRows(limits).map(([k, free, ultra]) => (
                  <div key={k} className="grid grid-cols-[1fr_auto_auto] gap-x-4 border-t border-border/60 px-4 py-2 text-[12.5px]">
                    <span className="text-foreground">{k}</span>
                    <span className="w-20 text-right text-muted-foreground">{free}</span>
                    <span className="flex w-20 items-center justify-end gap-1 text-foreground"><Check className="h-3.5 w-3.5 text-aura" />{ultra}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === "pay" && (
          <div className="space-y-3 px-5 pb-5 text-sm">
            <img src={qr} alt={`UPI QR for ₹${plan.price}`} width={224} height={346} loading="eager" decoding="async" fetchPriority="high" className="mx-auto w-56 rounded-lg bg-white p-3 object-contain" />
            <button type="button" onClick={() => copy(UPI_ID)}
              className="flex w-full items-center justify-between rounded-lg border border-border px-3 py-2">
              <span>{UPI_ID}</span><Copy className="h-4 w-4" />
            </button>
            <a href={upiLink(plan.price, plan.plan)}
              className="block w-full rounded-full bg-primary py-2.5 text-center font-medium text-primary-foreground">
              Pay with UPI
            </a>
            <input value={utr} onChange={(e) => setUtr(e.target.value.replace(/\D/g, "").slice(0, 12))}
              inputMode="numeric" placeholder="12-digit UTR / UPI Ref number"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 outline-none" />
            <button type="button" disabled={busy} onClick={() => void submit()}
              className="w-full rounded-full border border-primary py-2.5 font-medium text-primary disabled:opacity-50">
              {busy ? "Submitting…" : "Submit Payment"}
            </button>
            <button type="button" onClick={() => setStep("plan")} className="w-full text-xs text-muted-foreground">← Back</button>
          </div>
        )}

        {step === "admin" && (
          <div className="space-y-2 px-5 pb-5 text-sm">
            {pending.length === 0 && <p className="text-center text-muted-foreground">No pending payments.</p>}
            {pending.map((r) => (
              <div key={r.id} className="space-y-1 rounded-lg border border-border p-3">
                <div className="font-medium">{r.email ?? "user"}</div>
                <div className="text-muted-foreground">{r.plan === "ultra" ? "AURA Ultra" : "AURA Flash"} · ₹{r.amount} · {new Date(r.created_at).toLocaleString()}</div>
                <button type="button" onClick={() => copy(r.utr_number)} className="flex items-center gap-1 font-mono">UTR {r.utr_number} <Copy className="h-3 w-3" /></button>
                <div className="flex gap-2 pt-1">
                  <button type="button" onClick={() => void review(r.id, true)} className="flex-1 rounded-full bg-primary py-1.5 text-primary-foreground">✓ Approve</button>
                  <button type="button" onClick={() => void review(r.id, false)} className="flex-1 rounded-full border border-border py-1.5">✕ Reject</button>
                </div>
              </div>
            ))}
            <button type="button" onClick={() => setStep("plan")} className="w-full text-xs text-muted-foreground">← Back</button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
