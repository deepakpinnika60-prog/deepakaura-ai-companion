import { Suspense, useEffect, useState, type ReactNode } from "react";
import { ClientOnly, Link } from "@tanstack/react-router";
import { Loader2, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
function Account({ children }: { children: (uid: string) => ReactNode }) {
  const [uid, setUid] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setUid(data.session?.user.id ?? null);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) =>
      setUid(session?.user.id ?? null),
    );
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);
  if (uid === undefined) return <AppLoading />;
  if (!uid)
    return (
      <div className="grid min-h-[70dvh] place-content-center justify-items-center gap-5 px-6 text-center">
        <LockKeyhole className="size-8 text-primary" />
        <h1 className="font-serif text-3xl">Your private apps</h1>
        <Button asChild>
          <Link to="/">Sign in to AURA</Link>
        </Button>
      </div>
    );
  return <Suspense fallback={<AppLoading />}>{children(uid)}</Suspense>;
}
export function AppLoading() {
  return (
    <div role="status" className="grid min-h-[60dvh] place-content-center">
      <Loader2 className="size-6 animate-spin text-primary" />
      <span className="sr-only">Loading apps</span>
    </div>
  );
}
export function AuraAppBoundary({ children }: { children: (uid: string) => ReactNode }) {
  return (
    <ClientOnly fallback={<AppLoading />}>
      <Account>{children}</Account>
    </ClientOnly>
  );
}
