import { MCP_APP_CATALOG } from "@/components/McpApps";

/** Fixed MAX additions, checked against vendor documentation on 25 December 2026.
 * Registration-dependent services are deliberately NOT offered as working connections. */
const additions = [
  {
    id: "todoist",
    name: "Todoist",
    url: "https://ai.todoist.net/mcp",
    category: "Productivity",
    tagline: "Tasks, projects and daily reviews",
    about:
      "Research your tasks and projects using Todoist's hosted server. Changes still require approval.",
    source: "https://developer.todoist.com/api/v1/todoist-mcp.md",
  },
  {
    id: "intercom",
    name: "Intercom (US)",
    url: "https://mcp.intercom.com/mcp",
    category: "Productivity",
    tagline: "Customer conversations and contacts",
    about:
      "Use this endpoint for US-hosted Intercom workspaces. Authorization determines the available actions.",
    source: "https://developers.intercom.com/docs/guides/mcp",
  },
  {
    id: "intercom-eu",
    name: "Intercom (EU)",
    url: "https://mcp.eu.intercom.com/mcp",
    category: "Productivity",
    tagline: "European-hosted support workspaces",
    about:
      "Use this endpoint for EU-hosted Intercom workspaces. Australian workspaces are not supported by the vendor's current guide.",
    source: "https://developers.intercom.com/docs/guides/mcp",
  },
  {
    id: "figma",
    name: "Figma",
    url: "https://mcp.figma.com/mcp",
    category: "Developer",
    tagline: "Design context, components and canvas",
    about:
      "Figma currently restricts access to catalog-approved clients. MAX must be approved before this connection can be offered.",
    source: "https://developers.figma.com/docs/figma-mcp-server/remote-server-installation/",
    setup: "Requires Figma client approval",
  },
  {
    id: "slack",
    name: "Slack",
    url: "",
    category: "Productivity",
    tagline: "Search conversations and team context",
    about:
      "Slack requires a registered internal or Marketplace app with server-only OAuth credentials. Its server does not support automatic client registration.",
    source: "https://docs.slack.dev/ai/slack-mcp-server/connect-to-harnesses/",
    setup: "Requires a registered Slack app",
  },
  {
    id: "box",
    name: "Box",
    url: "https://mcp.box.com",
    category: "Productivity",
    tagline: "Search files, folders and documents",
    about:
      "A Box admin must enable MCP and create integration credentials for MAX. No account access is granted by this catalog entry.",
    source: "https://developer.box.com/guides/box-mcp/setup",
    setup: "Requires Box admin configuration",
  },
] as const;

export type MaxCatalogApp = {
  id: string;
  name: string;
  url: string;
  category: string;
  tagline: string;
  about: string;
  source?: string;
  setup?: string;
  mode?: "google" | "website";
  website?: string;
  googleId?: "google_mail" | "google_calendar" | "google_drive";
};
const personalApps: MaxCatalogApp[] = [
  {
    id: "gmail",
    name: "Gmail",
    url: "",
    category: "Google",
    tagline: "Read emails and review draft replies",
    about: "Use MAX's existing per-user Gmail authorization. Sending still requires approval.",
    mode: "google",
    googleId: "google_mail",
    website: "https://mail.google.com/",
  },
  {
    id: "google-calendar",
    name: "Google Calendar",
    url: "",
    category: "Google",
    tagline: "Meetings, schedules and open slots",
    about:
      "Use MAX's existing per-user Calendar connection. Review proposed changes before approval.",
    mode: "google",
    googleId: "google_calendar",
    website: "https://calendar.google.com/",
  },
  {
    id: "google-drive",
    name: "Google Drive",
    url: "",
    category: "Google",
    tagline: "Find documents and read your files",
    about:
      "Connect your Drive through MAX's existing Google connection. Available actions depend on your granted permissions.",
    mode: "google",
    googleId: "google_drive",
    website: "https://drive.google.com/",
  },
  {
    id: "google-sheets",
    name: "Google Sheets",
    url: "",
    category: "Google",
    tagline: "Read spreadsheets through your Drive connection",
    about:
      "MAX's Drive tools can read Sheets. This is not a separate cell-editing integration; new Sheets API actions are not enabled here.",
    mode: "google",
    googleId: "google_drive",
    website: "https://sheets.google.com/",
    source: "https://developers.google.com/workspace/sheets/api/scopes",
  },
  {
    id: "google-contacts",
    name: "Google Contacts",
    url: "",
    category: "Google",
    tagline: "Open and manage contacts yourself",
    about:
      "Open Google Contacts yourself. MAX does not have a People API integration or access to your contact list.",
    mode: "website",
    website: "https://contacts.google.com/",
    setup: "Contacts API integration not configured",
  },
  {
    id: "zomato",
    name: "Zomato",
    url: "",
    category: "Food & shopping",
    tagline: "Explore restaurants on the website",
    about:
      "Open Zomato yourself or describe a browser research task. MAX has no authorized ordering integration. Final orders and payments remain yours.",
    mode: "website",
    website: "https://www.zomato.com/",
    source: "https://www.zomato.com/policies/api-policy/",
    setup: "No direct account integration",
  },
  {
    id: "swiggy",
    name: "Swiggy",
    url: "https://mcp.swiggy.com/food",
    category: "Food & shopping",
    tagline: "Food discovery with official partner setup",
    about:
      "Swiggy's official food MCP requires allowlisting and delegated user authorization for agent platforms. MAX is not registered with Swiggy. You can open its website yourself.",
    website: "https://www.swiggy.com/",
    source: "https://mcp.swiggy.com/builders/docs/start/enterprise/",
    setup: "Requires Swiggy platform onboarding",
  },
  ...[
    { id: "instagram", name: "Instagram", website: "https://www.instagram.com/" },
    { id: "facebook", name: "Facebook", website: "https://www.facebook.com/" },
    { id: "threads", name: "Threads", website: "https://www.threads.com/" },
  ].map((app) => ({
    ...app,
    url: "",
    category: "Social",
    tagline: "Open your account on the official website",
    about: `${app.name} account reading and publishing require a registered Meta app and approved permissions. Those direct actions are not enabled in MAX. You can open the website yourself; no account access is granted.`,
    mode: "website" as const,
    setup: "Requires registered Meta app permissions",
    source: "https://developers.facebook.com/documentation/development/permissions",
  })),
];
export const MAX_CONNECTOR_CATALOG: readonly MaxCatalogApp[] = [
  ...personalApps,
  ...MCP_APP_CATALOG,
  ...additions,
];

/** Website and Google entries never masquerade as MCP authorization, especially with empty URLs. */
export function maxCatalogConnection<T extends { url: string }>(
  app: MaxCatalogApp,
  rows: readonly T[],
): T | undefined {
  if (!app.url || app.mode) return undefined;
  const normalize = (url: string) =>
    (url === "https://mcp.canva.com/mcp" ? "https://api.canva.com/connect/v1/mcp" : url)
      .replace(/\/+$/, "")
      .toLowerCase();
  return rows.find((row) => normalize(row.url) === normalize(app.url));
}

/** No credentials in connection URLs; the server independently rejects unsafe hosts. */
export function maxCustomConnection(name: string, raw: string) {
  const title = name.trim();
  if (!title || title.length > 60) throw new Error("Use an app name between 1 and 60 characters.");
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error("Enter the app's official HTTPS connection link.");
  }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash)
    throw new Error("Use an HTTPS connection link without passwords, keys or query parameters.");
  if (
    url.hostname === "localhost" ||
    url.hostname.endsWith(".localhost") ||
    url.hostname.endsWith(".local") ||
    /^[\d.]+$/.test(url.hostname) ||
    url.hostname.includes(":")
  )
    throw new Error("Use a public service hostname, not a local or numeric address.");
  return { name: title, url: url.toString() };
}
