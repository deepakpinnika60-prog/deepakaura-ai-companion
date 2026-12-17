export type ChatArtifact = { id: string; name: string; language: string; content: string; url?: string; mime?: string; revisions?: { content: string; createdAt: number }[]; canvasId?: string };
export function privateReasoningFilter() {
  let buffer = "", hidden = false;
  return (chunk: string, finish = false) => {
    buffer += chunk;
    let output = "";
    for (;;) {
      const tag = hidden ? "</think>" : "<think>";
      const at = buffer.toLowerCase().indexOf(tag);
      if (at >= 0) { if (!hidden) output += buffer.slice(0, at); buffer = buffer.slice(at + tag.length); hidden = !hidden; continue; }
      if (finish) { if (!hidden) output += buffer; buffer = ""; break; }
      let hold = 0;
      for (let n = 1; n < tag.length; n++) if (buffer.toLowerCase().endsWith(tag.slice(0, n))) hold = n;
      if (!hidden) output += buffer.slice(0, buffer.length - hold);
      buffer = buffer.slice(buffer.length - hold);
      break;
    }
    return output;
  };
}
export function detectArtifacts(answer: string): ChatArtifact[] {
  const result: ChatArtifact[] = [];
  for (const match of answer.matchAll(/```([\w+-]+)(?:[ \t]+([^\n]+))?\n([\s\S]*?)```/g)) {
    const language = match[1] ?? "text", content = match[3] ?? "";
    if (language === "aura-ui" || language === "think") continue;
    const lines = content.trim().split("\n").length;
    if (!match[2] && !/^(html|svg)$/.test(language)) continue; // only runnable pages or named files open Canvas
    if (lines < 3 && !/^(html|svg)$/.test(language)) continue;
    const extension = ({ javascript: "js", typescript: "ts", python: "py", markdown: "md" } as Record<string,string>)[language] ?? language;
    const candidate = match[2]?.trim().replace(/^filename[=:]\s*/i, "");
    const name = candidate && /^[\w .-]{1,100}$/.test(candidate) ? candidate : `${smartName(content, result.length + 1)}.${extension}`;
    result.push({ id: `code-${result.length}`, name, language, content });
  }
  return result.slice(0, 6);
}
export function previewDocument(content: string): string {
  // Opaque origin, no network requests from scripts, no forms/popups/top navigation; only pictures and Google web fonts load from outside.
  const policy = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline' https://fonts.googleapis.com; img-src data: blob: https:; media-src data: blob: https:; font-src data: https://fonts.gstatic.com; connect-src 'none'; form-action 'none'; base-uri 'none'";
  const base = /<style|style=|<svg/i.test(content) ? "" : "<style>body{margin:0;padding:24px;font-family:system-ui,sans-serif;color:#1f2937;background:linear-gradient(135deg,#fff7ed,#fdf2f8 50%,#eef2ff);min-height:100vh}button{background:linear-gradient(135deg,#f97316,#ec4899);color:#fff;border:0;border-radius:10px;padding:8px 16px;cursor:pointer}</style>";
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="viewport" content="width=device-width,initial-scale=1">${base}`;
  // Fit any generated layout to the preview: tall content grows and scrolls instead of being cut at top/bottom.
  const fit = "<style>*,*::before,*::after{box-sizing:border-box}html,body{height:auto!important;min-height:100%!important;overflow:auto!important;max-width:100%}body{min-height:100vh!important;overflow-x:hidden!important}img,svg,canvas,video{max-width:100%}</style>";
  const withMeta = /<head[\s>]/i.test(content) ? content.replace(/(<head[^>]*>)/i, `$1${meta}`) : `${meta}${content}`;
  return /<\/body>/i.test(withMeta) ? withMeta.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${fit}</body>`) : `${withMeta}${fit}`;
}
export type ChatEvent = { type: string; text?: string; turn?: string; error?: string; provider?: string; model?: string; sources?: { title: string; snippet: string; url: string }[]; artifacts?: ChatArtifact[]; stdout?: string; stderr?: string; questions?: string[]; tests?: unknown };
export function ndjsonParser(onEvent: (event: ChatEvent) => void) {
  let buffer = "";
  const read = (line: string) => {
    if (!line.trim()) return;
    const value: unknown = JSON.parse(line);
    if (!value || typeof value !== "object" || !("type" in value) || typeof value.type !== "string") throw new Error("Invalid chat event.");
    onEvent(value as ChatEvent);
  };
  return { push(chunk: string) { buffer += chunk; const lines = buffer.split("\n"); buffer = lines.pop() ?? ""; lines.forEach(read); }, finish() { read(buffer); buffer = ""; } };
}
/** Readable file name from the code itself (title, heading, class or function name), like ChatGPT. */
export function smartName(content: string, n: number): string {
  const hit = content.match(/<title>([^<]{2,60})<\/title>/i)?.[1] ?? content.match(/<h1[^>]*>([^<]{2,60})</i)?.[1]
    ?? content.match(/^#\s+(.{2,60})$/m)?.[1] ?? content.match(/\b(?:class|def|function|const)\s+([A-Za-z_]\w{2,40})/)?.[1];
  const slug = (hit ?? "").replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return slug || `aura-${n}`;
}
