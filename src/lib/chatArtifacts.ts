export type ChatArtifact = { id: string; name: string; language: string; content: string; url?: string; mime?: string };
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
    if (!match[2] && lines < 12 && !/^(html|svg)$/.test(language)) continue;
    const extension = ({ javascript: "js", typescript: "ts", python: "py", markdown: "md" } as Record<string,string>)[language] ?? language;
    const candidate = match[2]?.trim().replace(/^filename[=:]\s*/i, "");
    const name = candidate && /^[\w .-]{1,100}$/.test(candidate) ? candidate : `aura-${result.length + 1}.${extension}`;
    result.push({ id: `code-${result.length}`, name, language, content });
  }
  if (!result.length && answer.length > 1800 && /^#{1,3}\s/m.test(answer)) result.push({ id: "document", name: "AURA document.md", language: "markdown", content: answer });
  return result.slice(0, 6);
}
export function previewDocument(content: string): string {
  // Opaque origin, no network, no forms/popups/top navigation; scripts may only operate inside the preview.
  const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'";
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}">`;
  return /<head[\s>]/i.test(content) ? content.replace(/(<head[^>]*>)/i, `$1${meta}`) : `${meta}${content}`;
}
export type ChatEvent = { type: string; text?: string; error?: string; provider?: string; model?: string; sources?: { title: string; snippet: string; url: string }[]; artifacts?: ChatArtifact[]; stdout?: string; stderr?: string };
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