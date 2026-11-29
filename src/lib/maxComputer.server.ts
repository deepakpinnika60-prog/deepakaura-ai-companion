/**
 * MAX's private cloud computer: a throwaway E2B Linux sandbox per code step.
 * Plain HTTPS (no SDK) so it runs on Workers; the API key only ever goes to api.e2b.app,
 * and sandbox traffic only to hosts built from E2B's own sandbox id.
 */
const API = "https://api.e2b.app";
const TEMPLATE = "code-interpreter-v1";
const OUT_DIR = "/home/user/output";
export const IN_DIR = "/home/user/input";
const MARK = "__MAX_FILES__";
export const MAX_FILES = 6;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export type RunFile = { name: string; mime: string; bytes: Uint8Array };
export type RunResult = { stdout: string; stderr: string; error: string | null; charts: Uint8Array[]; files: RunFile[] };
type Box = { id: string; host: (port: number) => string; headers: Record<string, string> };

export const computerAvailable = () => !!process.env.E2B_API_KEY;

const MIME: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", svg: "image/svg+xml", csv: "text/csv", txt: "text/plain", md: "text/markdown",
  json: "application/json", html: "text/html", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", pdf: "application/pdf",
};
export const mimeFor = (name: string) => MIME[name.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream";

/** Only plain file names (no folders, no tricks) from the output folder are collected. */
export function safeFileName(n: string): string | null {
  const s = n.trim();
  return /^[\w][\w .\-]{0,80}\.[a-z0-9]{1,5}$/i.test(s) && !s.includes("..") ? s : null;
}

/** The script MAX runs: user code first, then a manifest of the files it saved. */
export function wrapCode(code: string): string {
  return `import os\nos.makedirs(${JSON.stringify(OUT_DIR)}, exist_ok=True)\nos.chdir(${JSON.stringify(OUT_DIR)})\n${code}\n
import json as _j, os as _o
print(${JSON.stringify(MARK)} + _j.dumps([f for f in sorted(_o.listdir(${JSON.stringify(OUT_DIR)})) if _o.path.isfile(_o.path.join(${JSON.stringify(OUT_DIR)}, f))]))`;
}

async function start(): Promise<Box> {
  const key = process.env.E2B_API_KEY;
  if (!key) throw new Error("MAX's computer isn't set up yet.");
  const r = await fetch(`${API}/sandboxes`, {
    method: "POST", headers: { "X-API-KEY": key, "Content-Type": "application/json" },
    body: JSON.stringify({ templateID: TEMPLATE, timeout: 240 }),
  });
  if (!r.ok) throw new Error(`Cloud computer didn't start [${r.status}]: ${(await r.text()).slice(0, 160)}`);
  const j = (await r.json()) as { sandboxID?: string; envdAccessToken?: string; trafficAccessToken?: string };
  const id = String(j.sandboxID ?? "");
  if (!/^[a-z0-9]{6,64}$/.test(id)) throw new Error("Cloud computer returned an unexpected id.");
  const headers: Record<string, string> = {};
  if (j.envdAccessToken) headers["X-Access-Token"] = j.envdAccessToken;
  if (j.trafficAccessToken) headers["E2B-Traffic-Access-Token"] = j.trafficAccessToken;
  return { id, host: (port) => `https://${port}-${id}.e2b.app`, headers };
}

async function stop(box: Box) {
  const key = process.env.E2B_API_KEY;
  if (key) await fetch(`${API}/sandboxes/${box.id}`, { method: "DELETE", headers: { "X-API-KEY": key } }).catch(() => undefined);
}

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function execute(box: Box, code: string, ms = 90_000, signal?: AbortSignal) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(`${box.host(49999)}/execute`, {
      method: "POST", signal: signal ? AbortSignal.any([signal, c.signal]) : c.signal, headers: { ...box.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ code: wrapCode(code), language: "python" }),
    });
    if (!r.ok) throw new Error(`Code run failed [${r.status}]: ${(await r.text()).slice(0, 160)}`);
    return parseExecution(await r.text());
  } finally { clearTimeout(t); }
}

/** Reads the computer's line-by-line run log into output, error, inline charts and the saved-file list. */
export function parseExecution(text: string) {
  let stdout = "", stderr = "", error: string | null = null, names: string[] = [];
  const charts: string[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    let m: { type?: string; text?: string; png?: string; name?: string; value?: string; traceback?: string };
    try { m = JSON.parse(line); } catch { continue; }
    if (m.type === "stdout") {
      const s = String(m.text ?? "");
      const at = s.indexOf(MARK);
      if (at >= 0) { try { names = JSON.parse(s.slice(at + MARK.length).trim()); } catch { names = []; } stdout += s.slice(0, at); }
      else stdout += s;
    } else if (m.type === "stderr") stderr += String(m.text ?? "");
    else if (m.type === "result" && m.png) charts.push(m.png);
    else if (m.type === "error") error = `${m.name ?? "Error"}: ${m.value ?? ""}\n${String(m.traceback ?? "").replace(/\x1b\[[0-9;]*m/g, "").slice(-1500)}`;
  }
  return { stdout: stdout.slice(-6000), stderr: stderr.slice(-2000), error, charts, names: names.map(String).map(safeFileName).filter((x): x is string => !!x).slice(0, MAX_FILES) };
}

async function readFile(box: Box, name: string): Promise<Uint8Array | null> {
  const r = await fetch(`${box.host(49983)}/files?path=${encodeURIComponent(`${OUT_DIR}/${name}`)}`, { headers: box.headers }).catch(() => null);
  if (!r?.ok) return null;
  const buf = new Uint8Array(await r.arrayBuffer());
  return buf.byteLength > 0 && buf.byteLength <= MAX_FILE_BYTES ? buf : null;
}

/**
 * Runs Python on a fresh computer. When the code crashes, `fix` gets the traceback and may
 * return corrected code for one more try on the same machine (self-healing).
 */
export async function runOnComputer(code: string, fix?: (err: string) => Promise<string | null>, inputs: { name: string; bytes: Uint8Array }[] = [], signal?: AbortSignal): Promise<RunResult & { code: string }> {
  const box = await start();
  try {
    signal?.throwIfAborted();
    if (inputs.length) await execute(box, `os.makedirs(${JSON.stringify(IN_DIR)}, exist_ok=True)`, 15_000, signal);
    for (const f of inputs) {
      const name = safeFileName(f.name);
      if (!name) continue;
      const fd = new FormData();
      fd.append("file", new Blob([f.bytes as BlobPart]), name);
      const r = await fetch(`${box.host(49983)}/files?path=${encodeURIComponent(`${IN_DIR}/${name}`)}`, { method: "POST", signal, headers: box.headers, body: fd });
      if (!r.ok) throw new Error(`Couldn't copy your file to MAX's computer [${r.status}]`);
    }
    let run = await execute(box, code, signal ? 45_000 : 90_000, signal);
    if (run.error && fix) {
      const next = await fix(run.error).catch(() => null);
      if (next && next.trim() !== code.trim()) { code = next; run = await execute(box, code, signal ? 45_000 : 90_000, signal); }
    }
    const files: RunFile[] = [];
    for (const name of run.names) {
      const bytes = await readFile(box, name);
      if (bytes) files.push({ name, mime: mimeFor(name), bytes });
    }
    // Inline charts only when the code didn't save them as files itself.
    const charts = files.some((f) => f.mime.startsWith("image/")) ? [] : run.charts.slice(0, 3).map(b64);
    return { code, stdout: run.stdout, stderr: run.stderr, error: run.error, charts, files };
  } finally { await stop(box); }
}

/** Pulls the Python out of a model answer (```python fences or bare code). */
export function extractPython(raw: string): string {
  const m = raw.match(/```(?:python|py)?\s*\n([\s\S]*?)```/i);
  return (m ? m[1] : raw).trim().slice(0, 12000);
}
