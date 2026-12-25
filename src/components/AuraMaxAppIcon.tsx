import type { ReactNode } from "react";
import {
  BookOpen, Bot, Boxes, Bug, CalendarDays, CircleHelp, Cloud, Code2,
  ContactRound, Database, FileSpreadsheet, Folder, Github, Layers,
  Mail, MessageCircle, Search, ShoppingBag, Utensils,
  type LucideIcon,
} from "lucide-react";

const serviceIcons: Record<string, LucideIcon> = {
  github: Github, "google-contacts": ContactRound, intercom: MessageCircle,
  "intercom-eu": MessageCircle, sentry: Bug, deepwiki: BookOpen,
  huggingface: Bot, context7: Code2, exa: Search, mslearn: BookOpen,
  buffer: Layers, airtable: Database, box: Boxes, atlassian: Cloud,
  swiggy: ShoppingBag, zomato: Utensils,
};

function vector(id: string): ReactNode {
  switch (id) {
    case "gmail": return <><path fill="#4285f4" d="M3 7h4v16H3z"/><path fill="#34a853" d="M25 7h4v16h-4z"/><path fill="#ea4335" d="M3 7l13 10L29 7v6L16 23 3 13z"/><path fill="#fbbc04" d="M25 7l4-3v9l-4 3z"/><path fill="#c5221f" d="M3 4l4 3v9l-4-3z"/></>;
    case "google-drive": return <><path fill="#0f9d58" d="M12 3h8L6 27 2 20z"/><path fill="#f4b400" d="M12 3h8l14 24h-8z"/><path fill="#4285f4" d="M6 19h20l4 8H2z"/></>;
    case "google-calendar": return <><path fill="#4285f4" d="M4 4h24v24H4z"/><path fill="#fff" d="M8 8h16v16H8z"/><path fill="#fbbc04" d="M20 28h8v-8z"/><path fill="#34a853" d="M4 20h4v8H4z"/><path fill="#ea4335" d="M4 4h8v4H4z"/><text x="16" y="20" textAnchor="middle" fontSize="11" fontWeight="600" fill="#4285f4">31</text></>;
    case "google-sheets": return <><path fill="#0f9d58" d="M7 2h13l6 6v22H7z"/><path fill="#87ceac" d="M20 2v6h6z"/><path fill="none" stroke="#fff" strokeWidth="1.5" d="M11 14h11v10H11zM11 19h11M16 14v10"/></>;
    case "figma": return <><path fill="#f24e1e" d="M10 2h6v10h-6a5 5 0 010-10"/><path fill="#ff7262" d="M16 2h5a5 5 0 010 10h-5"/><path fill="#a259ff" d="M10 12h6v10h-6a5 5 0 010-10"/><circle cx="21" cy="17" r="5" fill="#1abcfe"/><path fill="#0acf83" d="M10 22h6v5a5 5 0 11-6-5"/></>;
    case "slack": return <><g strokeWidth="5" strokeLinecap="round"><path stroke="#36c5f0" d="M4 12h9M12 4v2"/><path stroke="#2eb67d" d="M20 4v9M28 12h-2"/><path stroke="#ecb22e" d="M28 20h-9M20 28v-2"/><path stroke="#e01e5a" d="M12 28v-9M4 20h2"/></g></>;
    case "notion": return <><rect x="4" y="3" width="25" height="26" rx="2" fill="#fff" stroke="#191919" strokeWidth="1.7"/><path stroke="#191919" strokeWidth="2.8" fill="none" d="M10 24V9l13 15V9M7 9h6M20 9h6M7 24h6"/></>;
    case "instagram": return <><rect x="4" y="4" width="24" height="24" rx="7" fill="none" stroke="#d83c83" strokeWidth="2.8"/><circle cx="16" cy="16" r="6" fill="none" stroke="#ee7451" strokeWidth="2.8"/><circle cx="23" cy="9" r="1.8" fill="#bc3d98"/></>;
    case "facebook": return <><circle cx="16" cy="16" r="15" fill="#1877f2"/><path fill="#fff" d="M18 30V19h4l1-5h-5v-3c0-2 1-2 4-2V4c-7-1-10 2-10 7v3H9v5h3v11z"/></>;
    case "threads": return <><path stroke="#222" strokeWidth="2.4" strokeLinecap="round" fill="none" d="M25 8C20-1 5 3 5 16c0 17 23 16 23 3 0-8-17-11-17-2 0 7 11 8 11-2 0-6-6-8-10-5"/></>;
    case "todoist": return <><rect x="2" y="2" width="28" height="28" rx="7" fill="#e44332"/><g stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round"><path d="M8 10l5 3 11-7M8 16l5 3 11-7M8 22l5 3 11-7"/></g></>;
    case "linear": return <><circle cx="16" cy="16" r="14" fill="#6564d9"/><path stroke="#fff" strokeWidth="1.8" d="M5 18l9 9M5 12l15 15M8 8l17 17M14 5l13 13"/></>;
    case "vercel": return <path fill="#171717" d="M16 4L31 28H1z"/>;
    case "supabase": return <><path fill="#3ecf8e" d="M17 2L3 19h14z"/><path fill="#29996a" d="M15 13h14L15 31z"/></>;
    case "asana": return <><circle cx="16" cy="9" r="6" fill="#f06a6a"/><circle cx="7" cy="24" r="6" fill="#f06a6a"/><circle cx="25" cy="24" r="6" fill="#f06a6a"/></>;
    case "monday": return <><path stroke="#f62b54" strokeWidth="7" strokeLinecap="round" d="M5 22l7-12"/><path stroke="#ffcb00" strokeWidth="7" strokeLinecap="round" d="M15 22l7-12"/><circle cx="28" cy="20" r="3.5" fill="#00ca72"/></>;
    case "clickup": return <><path fill="none" stroke="#8c54ef" strokeWidth="5" d="M6 21q10 13 20 0"/><path fill="none" stroke="#ff529a" strokeWidth="5" d="M6 15L16 5l10 10"/></>;
    case "stripe": return <text x="16" y="27" textAnchor="middle" fontSize="31" fontWeight="800" fontStyle="italic" fill="#635bff">s</text>;
    case "canva": return <><circle cx="16" cy="16" r="15" fill="#16b9c5"/><text x="16" y="24" textAnchor="middle" fontFamily="Georgia,serif" fontSize="24" fontStyle="italic" fill="#fff">C</text></>;
    case "lovable": return <path fill="#ee5b78" d="M16 28L4 17C-4 6 9-1 16 8 23-1 36 6 28 17z"/>;
    default: return null;
  }
}

/** Inline vectors: no remote image requests or third-party trackers. */
export function AuraMaxAppIcon({ id, name }: { id: string; name: string }) {
  const drawing = vector(id);
  const Icon = serviceIcons[id] ?? ({ gmail: Mail, "google-calendar": CalendarDays,
    "google-drive": Folder, "google-sheets": FileSpreadsheet }[id]) ?? CircleHelp;
  return (
    <span aria-hidden="true" className="mx-app-mark" title={name}>
      {drawing ? <svg viewBox="0 0 32 32" width="30" height="30" focusable="false">{drawing}</svg> : <Icon size={27} strokeWidth={1.7} />}
    </span>
  );
}
