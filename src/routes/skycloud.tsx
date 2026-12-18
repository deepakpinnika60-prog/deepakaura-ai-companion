import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SkyCloudWorkspace } from "@/components/skycloud/SkyCloudWorkspace";
import { useSkyCloud } from "@/lib/skycloud/useSkyCloud";

export const Route = createFileRoute("/skycloud")({
  head: () => ({
    meta: [
      { title: "Sky Cloud by Neuron — voice and screen co-pilot" },
      { name: "description", content: "Share your screen and talk. Sky Cloud points, draws and guides you step by step, or drives your laptop for you with your approval." },
      { property: "og:title", content: "Sky Cloud by Neuron" },
      { property: "og:description", content: "A voice and screen co-pilot inside AURA: it sees your screen, shows you where to click, and can do it for you." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SkyCloudPage,
});

function SkyCloudPage() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const name = useRef("");
  useEffect(() => {
    const read = (user: { email?: string; user_metadata?: Record<string, unknown> } | undefined) => {
      setSignedIn(!!user);
      const meta = user?.user_metadata ?? {};
      const full = meta["full_name"] ?? meta["name"];
      name.current = typeof full === "string" && full ? full : (user?.email ?? "").split("@")[0] ?? "";
    };
    void supabase.auth.getSession().then(({ data }) => read(data.session?.user));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => read(session?.user));
    return () => data.subscription.unsubscribe();
  }, []);
  const sky = useSkyCloud(() => {
    const custom = localStorage.getItem("aura.customInstructions");
    const persona = localStorage.getItem("jarvis.persona");
    return { userName: name.current, ...(persona ? { persona } : {}), ...(custom ? { customInstructions: custom } : {}) };
  });
  return <SkyCloudWorkspace sky={sky} signedIn={signedIn} />;
}
