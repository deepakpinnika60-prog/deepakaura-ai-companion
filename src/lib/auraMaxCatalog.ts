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
};
export const MAX_CONNECTOR_CATALOG: readonly MaxCatalogApp[] = [...MCP_APP_CATALOG, ...additions];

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
