/** The Sky Cloud button that sits next to the profile. In the AURA app it opens the bar; elsewhere it opens the Sky Cloud page. */
import { useNavigate } from "@tanstack/react-router";
import { Cloud } from "lucide-react";
import { skyDesktop } from "@/lib/skycloud/skyDesktop";

export function SkyCloudButton({ className, onPress }: { className?: string; onPress?: () => void }) {
  const navigate = useNavigate();
  const open = async () => {
    onPress?.();
    // The app opens the bar itself when Sky Cloud is on; otherwise the page explains and sets it up.
    const opened = await skyDesktop()?.open().catch(() => false);
    if (!opened) void navigate({ to: "/skycloud" });
  };
  return (
    <button type="button" onClick={() => void open()} aria-label="Open Sky Cloud" title="Sky Cloud" className={className}>
      <Cloud className="h-[18px] w-[18px]" strokeWidth={1.7} aria-hidden="true" />
    </button>
  );
}
