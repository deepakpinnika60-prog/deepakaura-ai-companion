import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  CircleUserRound,
  ShieldCheck,
  Crown,
  Sparkles,
  Pencil,
  ChevronRight,
  Trash2,
  Loader2,
  Check,
  X,
  UserRound,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { deleteMyAccount } from "@/lib/account.functions";
import { AvatarCropModal } from "@/components/AvatarCropModal";

export type AccountPlan = "free" | "flash" | "ultra";

type AccountUser = { name: string; email: string; avatarUrl?: string | null };

function fileToDataUrl(file: File, maxDim = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("That image couldn't be read."));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unsupported"));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * ChatGPT-style Account page: centred avatar with an edit badge, name below,
 * one grouped card for email / account type / subscription, and a quiet
 * delete-account row. Every change saves straight to the user's profile.
 */
export function AccountPanel({
  user,
  plan,
  isAdmin,
  onUpdated,
  onUpgrade,
}: {
  user: AccountUser;
  plan: AccountPlan;
  isAdmin?: boolean;
  onUpdated: (next: { name?: string; email?: string; avatarUrl?: string | null }) => void;
  onUpgrade?: () => void;
}) {
  const [avatar, setAvatar] = useState<string | null>(user.avatarUrl ?? null);
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [editing, setEditing] = useState<"name" | "email" | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [cropSrc, setCropSrc] = useState<string | null>(null);

  useEffect(() => {
    setAvatar(user.avatarUrl ?? null);
    setName(user.name);
    setEmail(user.email);
  }, [user.avatarUrl, user.name, user.email]);

  const words = (name || email || "?").trim().split(/\s+/);
  const initials = (words.length > 1 ? words.map((p) => p.charAt(0)).join("") : words[0]).slice(0, 2).toUpperCase();

  const saveAvatar = async (next: string | null) => {
    setBusy("avatar");
    try {
      const { error } = await supabase.auth.updateUser({ data: { avatar_url: next } });
      if (error) throw error;
      setAvatar(next);
      onUpdated({ avatarUrl: next });
      toast.success(next ? "Photo updated" : "Photo removed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't update your photo");
    } finally {
      setBusy(null);
    }
  };

  const pickPhoto = async (f?: File | null) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast.error("Choose an image file.");
    try {
      setCropSrc(await fileToDataUrl(f, 1200));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    }
  };

  const startEdit = (field: "name" | "email") => {
    setDraft(field === "name" ? name : email);
    setEditing(field);
  };

  const commitEdit = async () => {
    const value = draft.trim();
    if (!editing) return;
    if (editing === "name") {
      if (!value) return toast.error("Name can't be empty");
      if (value === name) return setEditing(null);
      setBusy("name");
      const { error } = await supabase.auth.updateUser({ data: { full_name: value } });
      setBusy(null);
      if (error) return toast.error(error.message);
      setName(value);
      onUpdated({ name: value });
      toast.success("Name updated");
    } else {
      if (!/^\S+@\S+\.\S+$/.test(value)) return toast.error("Enter a valid email");
      if (value === email) return setEditing(null);
      setBusy("email");
      const { error } = await supabase.auth.updateUser({ email: value });
      setBusy(null);
      if (error) return toast.error(error.message);
      toast.success("Check your new inbox", { description: "Confirm the link we sent to finish changing your email." });
    }
    setEditing(null);
  };

  const doDelete = async () => {
    setBusy("delete");
    try {
      await deleteMyAccount();
      await supabase.auth.signOut();
      window.location.href = "/";
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
      setBusy(null);
    }
  };

  const planLabel = plan === "free" ? "Free" : "AURA Ultra";

  return (
    <div className="space-y-8 pb-2">
      {/* Avatar + name */}
      <div className="flex flex-col items-center">
        <div className="relative">
          <div className="flex h-[88px] w-[88px] items-center justify-center overflow-hidden rounded-full bg-aura text-primary-foreground ring-2 ring-aura/40 ring-offset-4 ring-offset-settings">
            {avatar ? (
              <img src={avatar} alt={name} className="h-full w-full object-cover" />
            ) : (
              <span className="text-[34px] font-normal tracking-wide">{initials}</span>
            )}
            {busy === "avatar" && (
              <div className="absolute inset-0 flex items-center justify-center rounded-full bg-background/60">
                <Loader2 className="h-5 w-5 animate-spin text-foreground" />
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label="Change photo"
            className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-settings bg-settings-card text-foreground transition active:scale-95"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void pickPhoto(e.target.files?.[0])} />
          {cropSrc && (
            <AvatarCropModal src={cropSrc} onCancel={() => setCropSrc(null)}
              onSave={(url) => { setCropSrc(null); void saveAvatar(url); }} />
          )}
        </div>

        {editing === "name" ? (
          <InlineEditor
            value={draft}
            onChange={setDraft}
            onSave={() => void commitEdit()}
            onCancel={() => setEditing(null)}
            busy={busy === "name"}
            placeholder="Your name"
            className="mt-4 w-full max-w-xs"
          />
        ) : (
          <button
            type="button"
            onClick={() => startEdit("name")}
            className="group mt-3 flex items-center gap-1.5 rounded-full px-3 py-1 transition active:bg-foreground/5"
          >
            <span className="font-serif text-[28px] leading-tight text-foreground">{name || "Add your name"}</span>
            <Pencil className="h-3.5 w-3.5 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
          </button>
        )}
        {avatar && (
          <button
            type="button"
            onClick={() => void saveAvatar(null)}
            disabled={busy !== null}
            className="mt-1 text-xs text-muted-foreground transition hover:text-foreground"
          >
            Remove photo
          </button>
        )}
      </div>

      {/* Details card */}
      <div className="overflow-hidden rounded-[20px] border border-settings-line bg-settings-card divide-y divide-settings-line">
        {editing === "email" ? (
          <div className="px-4 py-3">
            <div className="mb-2 text-xs text-muted-foreground">New email address</div>
            <InlineEditor
              value={draft}
              onChange={setDraft}
              onSave={() => void commitEdit()}
              onCancel={() => setEditing(null)}
              busy={busy === "email"}
              placeholder="you@example.com"
              type="email"
            />
          </div>
        ) : (
          <DetailRow Icon={CircleUserRound} label="Email" value={email} onClick={() => startEdit("email")} />
        )}
        <DetailRow
          Icon={isAdmin ? ShieldCheck : UserRound}
          label="Account"
          value={isAdmin ? "Owner · Admin" : "Member"}
        />
        <DetailRow
          Icon={plan === "free" ? Sparkles : Crown}
          label="Subscription"
          value={planLabel}
          valueClass={plan === "free" ? undefined : "text-foreground"}
        />
        {onUpgrade && (
          <button
            type="button"
            onClick={onUpgrade}
            className="flex min-h-[54px] w-full items-center gap-3 px-4 text-left text-[15.5px] text-aura transition active:bg-foreground/5"
          >
            {plan === "free" ? (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-aura/12 text-aura"><Sparkles className="h-[18px] w-[18px]" strokeWidth={1.9} /></span>
            ) : (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-aura/12 text-aura"><Crown className="h-[18px] w-[18px]" strokeWidth={1.9} /></span>
            )}
            <span className="flex-1">
              {plan === "free" ? "Upgrade to AURA Pro" : "Manage subscription"}
            </span>
            <ChevronRight className="h-5 w-5 text-muted-foreground" />
          </button>
        )}
      </div>

      {/* Delete account */}
      <div className="overflow-hidden rounded-[20px] border border-settings-line bg-settings-card">
        {confirmDelete ? (
          <div className="space-y-3 px-4 py-3.5">
            <p className="text-sm text-foreground">Delete your account?</p>
            <p className="text-xs text-muted-foreground">
              Your profile, chats, memories and files are erased for good. This can't be undone.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={busy === "delete"}
                className="flex-1 rounded-full bg-muted/60 py-2 text-sm text-foreground transition hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void doDelete()}
                disabled={busy === "delete"}
                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[color:var(--jarvis-red)] py-2 text-sm font-medium text-background transition hover:opacity-90 disabled:opacity-60"
              >
                {busy === "delete" && <Loader2 className="h-4 w-4 animate-spin" />}
                Delete forever
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="flex min-h-[54px] w-full items-center gap-3 px-4 text-left text-[15.5px] text-destructive transition active:bg-foreground/5"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-destructive/12 text-destructive"><Trash2 className="h-[18px] w-[18px]" strokeWidth={1.9} /></span>
            <span className="flex-1">Delete account</span>
          </button>
        )}
      </div>
    </div>
  );
}

function DetailRow({
  Icon,
  label,
  value,
  onClick,
  valueClass,
}: {
  Icon: typeof CircleUserRound;
  label: string;
  value: string;
  onClick?: () => void;
  valueClass?: string;
}) {
  const body = (
    <>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-aura/12 text-aura"><Icon className="h-[18px] w-[18px]" strokeWidth={1.9} /></span>
      <span className="text-[15.5px] text-foreground">{label}</span>
      <span className={`ml-auto min-w-0 truncate pl-3 text-right text-[14.5px] text-muted-foreground ${valueClass ?? ""}`}>{value}</span>
      {onClick && <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="flex min-h-[54px] w-full items-center gap-3 px-4 text-left transition active:bg-foreground/5">
      {body}
    </button>
  ) : (
    <div className="flex min-h-[54px] items-center gap-3 px-4">{body}</div>
  );
}

function InlineEditor({
  value,
  onChange,
  onSave,
  onCancel,
  busy,
  placeholder,
  type = "text",
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  onSave: () => void;
  onCancel: () => void;
  busy?: boolean;
  placeholder: string;
  type?: string;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <input
        autoFocus
        type={type}
        value={value}
        maxLength={type === "email" ? 120 : 60}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onSave();
          if (e.key === "Escape") onCancel();
        }}
        placeholder={placeholder}
        className="min-w-0 flex-1 rounded-xl bg-background/60 px-3.5 py-2.5 text-sm text-foreground outline-none ring-1 ring-border/40 placeholder:text-muted-foreground/60 focus:ring-[color:var(--aura-lav)]/60"
      />
      <button
        type="button"
        onClick={onCancel}
        aria-label="Cancel"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted/60 text-muted-foreground transition hover:text-foreground"
      >
        <X className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={busy}
        aria-label="Save"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition hover:opacity-90 disabled:opacity-60"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
      </button>
    </div>
  );
}
