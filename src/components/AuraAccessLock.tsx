import { useServerFn } from "@tanstack/react-start";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { lockAuraAccess } from "@/lib/auraAccess.functions";

export function AuraAccessLock() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const lock = useServerFn(lockAuraAccess);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (path === "/access") return null;
  return (
    <div className="fixed bottom-20 right-4 z-50 flex flex-col items-end gap-2">
      {error && (
        <p role="alert" className="rounded-lg bg-background p-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <button
        disabled={busy}
        className="rounded-full border border-border bg-background px-4 py-2 text-xs font-medium text-foreground shadow-lg"
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const result = await lock();
            if (!result.ok) throw new Error();
            await router.navigate({ to: "/access" });
            await router.invalidate();
          } catch {
            setError("Could not lock. Please try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Locking…" : "Lock website"}
      </button>
    </div>
  );
}
