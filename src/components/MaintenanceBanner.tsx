import { usePublicConfig } from "@/hooks/usePublicConfig";

/** Owner's notice from the admin Controls tab; hidden when empty. */
export function MaintenanceBanner() {
  const { maintenance_message } = usePublicConfig();
  if (!maintenance_message) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[60] border-b border-primary/30 bg-background/95 px-4 py-2 text-center text-xs text-foreground backdrop-blur">
      {maintenance_message}
    </div>
  );
}
