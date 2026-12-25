import {
  CalendarDays,
  ContactRound,
  FileSpreadsheet,
  Folder,
  Github,
  Mail,
  ShoppingBag,
  Utensils,
  type LucideIcon,
} from "lucide-react";

const marks: Record<string, { text?: string; Icon?: LucideIcon; tone: string }> = {
  gmail: { Icon: Mail, tone: "coral" },
  "google-calendar": { Icon: CalendarDays, tone: "blue" },
  "google-drive": { Icon: Folder, tone: "green" },
  "google-sheets": { Icon: FileSpreadsheet, tone: "green" },
  "google-contacts": { Icon: ContactRound, tone: "blue" },
  github: { Icon: Github, tone: "ink" },
  notion: { text: "N", tone: "ink" },
  figma: { text: "F", tone: "purple" },
  canva: { text: "C", tone: "teal" },
  instagram: { text: "ig", tone: "pink" },
  facebook: { text: "f", tone: "blue" },
  threads: { text: "@", tone: "ink" },
  zomato: { Icon: Utensils, tone: "coral" },
  swiggy: { Icon: ShoppingBag, tone: "orange" },
  slack: { text: "#", tone: "purple" },
  todoist: { text: "✓", tone: "coral" },
  linear: { text: "L", tone: "purple" },
  stripe: { text: "S", tone: "purple" },
  box: { text: "box", tone: "blue" },
  lovable: { text: "L", tone: "pink" },
};
/** Local vector/letter marks, not downloaded logos; every service has a readable fallback. */
export function AuraMaxAppIcon({ id, name }: { id: string; name: string }) {
  const mark = marks[id];
  const Icon = mark?.Icon;
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] ?? "")
    .join("")
    .toUpperCase();
  return (
    <span aria-hidden="true" className={`mx-app-mark mx-mark-${mark?.tone ?? "neutral"}`}>
      {Icon ? <Icon size={23} strokeWidth={1.8} /> : (mark?.text ?? initials)}
    </span>
  );
}
