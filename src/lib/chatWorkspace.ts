export function chatTool(text: string): { tool: "max" | "meetings" | "live"; goal: string } | null {
  const t = text.trim();
  const max = t.match(/^(?:\/max|@max|deep research|వివరంగా పరిశోధించు)\s+(.+)/i);
  if (max?.[1]) return { tool: "max", goal: max[1] };
  const meeting = t.match(/^(?:\/meet|join meeting|join meet|meeting join)\s+(https:\/\/\S+)/i);
  if (meeting?.[1]) {
    try { const u = new URL(meeting[1]); if (u.hostname === "meet.google.com" || u.hostname === "zoom.us" || u.hostname.endsWith(".zoom.us") || u.hostname === "teams.microsoft.com") return { tool: "meetings", goal: u.href }; } catch { /* invalid URL */ }
  }
  if (/^(?:\/live|start live|open live|voice call|లైవ్ ప్రారంభించు)$/i.test(t)) return { tool: "live", goal: "" };
  return null;
}

export function reviseSelection(content: string, start: number, end: number, replacement: string): string {
  if (start < 0 || end < start || end > content.length) throw new Error("Selection changed. Select the text again.");
  return content.slice(0, start) + replacement + content.slice(end);
}

export type QualityRow = { outcome: string; duration_ms: number; first_token_ms: number | null; rating: string | null; tier: string; provider: string | null; model: string | null };
export function qualitySummary(rows: QualityRow[]) {
  const successful = rows.filter(r => r.outcome === "success");
  const first = successful.filter(r => r.first_token_ms !== null);
  return { total: rows.length, failed: rows.filter(r => r.outcome === "failed").length, good: rows.filter(r => r.rating === "up").length, bad: rows.filter(r => r.rating === "down").length, averageMs: successful.length ? Math.round(successful.reduce((s,r) => s+r.duration_ms,0)/successful.length) : null, firstMs: first.length ? Math.round(first.reduce((s,r) => s+(r.first_token_ms ?? 0),0)/first.length) : null };
}