export type PluginConnection = { id: string; name: string; url: string; status: string };

export const PUBLIC_PLUGIN_URLS = [
  "https://mcp.deepwiki.com/mcp",
  "https://docs.mcp.cloudflare.com/mcp",
  "https://learn.microsoft.com/api/mcp",
  "https://mcp.context7.com/mcp",
  "https://huggingface.co/mcp",
  "https://mcp.exa.ai/mcp",
] as const;

export function isPublicPlugin(url: string) {
  return PUBLIC_PLUGIN_URLS.some((u) => u === url.replace(/\/+$/, ""));
}

export function pluginMention(text: string, apps: PluginConnection[]) {
  if (!text.startsWith("@")) return null;
  const app = [...apps].sort((a, b) => b.name.length - a.name.length).find((a) => {
    const prefix = `@${a.name}`;
    return text.slice(0, prefix.length).toLowerCase() === prefix.toLowerCase()
      && (!text[prefix.length] || /\s/.test(text[prefix.length]));
  });
  return app ? { app, prompt: text.slice(app.name.length + 1).trim() } : null;
}

export function insertPluginMention(text: string, name: string) {
  return `@${name} ${text.replace(/^@[^\n]*?(?=\s|$)/, "").trimStart()}`;
}