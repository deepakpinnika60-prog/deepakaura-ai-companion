import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SkyCloudHome } from "@/components/skycloud/SkyCloudHome";

export const Route = createFileRoute("/skycloud")({
  head: () => ({
    meta: [
      { title: "Sky Cloud by Neuron — tell your computer what to do" },
      { name: "description", content: "Sky Cloud floats at the top of your screen in the AURA app. It sees what you see, shows you where to click, and can click and type for you as you talk." },
      { property: "og:title", content: "Sky Cloud by Neuron" },
      { property: "og:description", content: "A voice and screen co-pilot in the AURA desktop app: it points, draws and works on your screen with you." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SkyCloudPage,
});

function SkyCloudPage() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setSignedIn(!!session));
    return () => data.subscription.unsubscribe();
  }, []);
  return <SkyCloudHome signedIn={signedIn} />;
}
