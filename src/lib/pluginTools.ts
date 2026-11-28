export type PluginToolSpec = {
  name: string;
  title?: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  readOnly: boolean;
};

/** Discovery includes every action; only the selected action needs its full schema. */
export function pluginToolCatalog(tools: PluginToolSpec[]): string {
  return JSON.stringify(tools.map(({ name, title, description, readOnly }) => ({
    name, title, description: description?.slice(0, 180), readOnly,
  })));
}

export function parsePluginDecision(text: string): {
  tool?: string; args?: Record<string, unknown>; done?: boolean; none?: boolean;
} | null {
  try {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const value: unknown = JSON.parse(match[0]);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    return value as ReturnType<typeof parsePluginDecision>;
  } catch { return null; }
}