/** The Shadow button that sits next to the profile. In the AURA app it opens the bar; elsewhere it opens the Shadow page. */
import { useNavigate } from "@tanstack/react-router";
import { Cloud } from "lucide-react";
import { skyDesktop } from "@/lib/skycloud/skyDesktop";

export function SkyCloudButton({ className, onPress }: { className?: string; onPress?: () => void }) {
  const navigate = useNavigate();
  const open = async () => {
    onPress?.();
    // The app opens the bar itself when Shadow is on; otherwise the page explains and sets it up.
    const opened = await skyDesktop()?.open().catch(() => false);
    if (!opened) void navigate({ to: "/skycloud" });
  };
  return (
    <button type="button" onClick={() => void open()} aria-label="Open Shadow" title="Shadow" className={className}>
      <Cloud className="h-[18px] w-[18px]" strokeWidth={1.7} aria-hidden="true" />
    </button>
  );
}
