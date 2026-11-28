/**
 * The actions MAX can take in each user's own Google apps. Read actions are used freely inside tasks;
 * changing actions (send, create) are only ever offered as suggestions that run after the user's Approve.
 */
import type { GoogleAppId } from "@/lib/googleApps";
import { GATEWAY_BASE_URL, GOOGLE_SCOPES, getConnectionKeyForUser } from "@/lib/appUserConnections.server";

export type GoogleTool = {
  app: GoogleAppId; name: string; title: string; description: string; readOnly: boolean;
  inputSchema: { type: "object"; properties: Record<string, unknown>; required?: string[] };
  run: (call: Caller, a: Record<string, any>) => Promise<string>;
};
type Caller = (path: string, init?: RequestInit) => Promise<any>;

const str = (description: string) => ({ type: "string", description });
const num = (description: string) => ({ type: "number", description });
const b64url = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => { try { return decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/")))); } catch { return ""; } };
const header = (m: any, n: string) => m?.payload?.headers?.find((h: any) => h.name?.toLowerCase() === n.toLowerCase())?.value ?? "";
function bodyText(p: any): string {
  if (!p) return "";
  if (p.mimeType === "text/plain" && p.body?.data) return unb64url(p.body.data);
  for (const part of p.parts ?? []) { const t = bodyText(part); if (t) return t; }
  if (p.mimeType === "text/html" && p.body?.data) return unb64url(p.body.data).replace(/<[^>]+>/g, " ");
  return "";
}
const mime = (a: Record<string, any>) => b64url(`To: ${a.to}\r\nSubject: ${a.subject ?? ""}\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n${a.body ?? ""}`);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const mdHtml = (md: string) => `<html><body>${md.split("\n").map((l) => { const h = /^(#{1,3})\s+(.*)/.exec(l); return h ? `<h${h[1].length}>${esc(h[2])}</h${h[1].length}>` : /^\s*[-*]\s+/.test(l) ? `<li>${esc(l.replace(/^\s*[-*]\s+/, ""))}</li>` : l.trim() ? `<p>${esc(l)}</p>` : ""; }).join("")}</body></html>`;
async function upload(call: Caller, name: string, target: string, type: string, content: string) {
  const b = "aura" + crypto.randomUUID().slice(0, 8);
  const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, mimeType: target })}\r\n--${b}\r\nContent-Type: ${type}\r\n\r\n${content}\r\n--${b}--`;
  const f = await call("/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink", { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${b}` }, body });
  return `Created "${f.name}": ${f.webViewLink ?? f.id}`;
}

export const GOOGLE_TOOLS: GoogleTool[] = [
  { app: "google_mail", name: "gmail_search", title: "Search email", readOnly: true, description: "Search the user's Gmail with Gmail search syntax (from:, subject:, newer_than:7d, is:unread…). Returns sender, subject, date, snippet and id.",
    inputSchema: { type: "object", properties: { query: str("Gmail search query"), max: num("1-10") }, required: ["query"] },
    run: async (call, a) => {
      const list = await call(`/gmail/v1/users/me/messages?q=${encodeURIComponent(String(a.query ?? ""))}&maxResults=${Math.min(10, Math.max(1, Number(a.max) || 8))}`);
      const ms = await Promise.all((list.messages ?? []).map((m: any) => call(`/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`)));
      return ms.length ? ms.map((m: any) => `- [${m.id}] ${header(m, "Date")} | ${header(m, "From")} | ${header(m, "Subject")} — ${m.snippet ?? ""}`).join("\n") : "No emails matched.";
    } },
  { app: "google_mail", name: "gmail_read", title: "Read an email", readOnly: true, description: "Read the full text of one email by id (from gmail_search).",
    inputSchema: { type: "object", properties: { id: str("message id") }, required: ["id"] },
    run: async (call, a) => { const m = await call(`/gmail/v1/users/me/messages/${encodeURIComponent(String(a.id))}?format=full`); return `From: ${header(m, "From")}\nSubject: ${header(m, "Subject")}\nDate: ${header(m, "Date")}\n\n${bodyText(m.payload).slice(0, 5000)}`; } },
  { app: "google_mail", name: "gmail_draft", title: "Save an email draft", readOnly: false, description: "Save a draft email in the user's Gmail (not sent).",
    inputSchema: { type: "object", properties: { to: str("recipient email"), subject: str("subject"), body: str("plain text body") }, required: ["to", "subject", "body"] },
    run: async (call, a) => { const d = await call("/gmail/v1/users/me/drafts", { method: "POST", body: JSON.stringify({ message: { raw: mime(a) } }) }); return `Draft saved in Gmail (${d.id}).`; } },
  { app: "google_mail", name: "gmail_send", title: "Send an email", readOnly: false, description: "Send an email from the user's Gmail.",
    inputSchema: { type: "object", properties: { to: str("recipient email"), subject: str("subject"), body: str("plain text body") }, required: ["to", "subject", "body"] },
    run: async (call, a) => { await call("/gmail/v1/users/me/messages/send", { method: "POST", body: JSON.stringify({ raw: mime(a) }) }); return `Email sent to ${a.to}.`; } },
  { app: "google_calendar", name: "calendar_events", title: "See upcoming events", readOnly: true, description: "List the user's events from now for the next N days (default 7), optionally matching text.",
    inputSchema: { type: "object", properties: { days: num("1-60"), query: str("optional text to match") } },
    run: async (call, a) => {
      const now = new Date(); const end = new Date(now.getTime() + Math.min(60, Math.max(1, Number(a.days) || 7)) * 864e5);
      const r = await call(`/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=25&timeMin=${now.toISOString()}&timeMax=${end.toISOString()}${a.query ? `&q=${encodeURIComponent(String(a.query))}` : ""}`);
      return (r.items ?? []).map((e: any) => `- ${e.start?.dateTime ?? e.start?.date} → ${e.end?.dateTime ?? e.end?.date}: ${e.summary ?? "(no title)"}${e.location ? ` @ ${e.location}` : ""}`).join("\n") || "No events in that period.";
    } },
  { app: "google_calendar", name: "calendar_add", title: "Add a calendar event", readOnly: false, description: "Create an event in the user's primary calendar (India time unless the time includes an offset).",
    inputSchema: { type: "object", properties: { title: str("event title"), start: str("ISO start, e.g. 2026-11-20T10:00:00"), end: str("ISO end"), description: str("details"), location: str("place") }, required: ["title", "start", "end"] },
    run: async (call, a) => {
      const e = await call("/calendar/v3/calendars/primary/events", { method: "POST", body: JSON.stringify({ summary: a.title, description: a.description, location: a.location, start: { dateTime: a.start, timeZone: "Asia/Kolkata" }, end: { dateTime: a.end, timeZone: "Asia/Kolkata" } }) });
      return `Event added: ${e.summary} (${e.htmlLink ?? e.id})`;
    } },
  { app: "google_drive", name: "drive_search", title: "Find files", readOnly: true, description: "Find files in the user's Google Drive by words in the name or content.",
    inputSchema: { type: "object", properties: { text: str("words to look for") }, required: ["text"] },
    run: async (call, a) => {
      const t = String(a.text ?? "").replace(/['\\]/g, " ");
      const r = await call(`/drive/v3/files?pageSize=10&fields=files(id,name,mimeType,modifiedTime,webViewLink)&q=${encodeURIComponent(`(name contains '${t}' or fullText contains '${t}') and trashed = false`)}`);
      return (r.files ?? []).map((f: any) => `- [${f.id}] ${f.name} (${f.mimeType}, ${f.modifiedTime}) ${f.webViewLink ?? ""}`).join("\n") || "No files matched.";
    } },
  { app: "google_drive", name: "drive_read", title: "Read a Doc, Sheet or text file", readOnly: true, description: "Read the text of a Google Doc, Google Sheet (as CSV), Slides or a plain text file by id.",
    inputSchema: { type: "object", properties: { id: str("file id from drive_search") }, required: ["id"] },
    run: async (call, a) => {
      const id = encodeURIComponent(String(a.id));
      const f = await call(`/drive/v3/files/${id}?fields=name,mimeType`);
      const as = f.mimeType === "application/vnd.google-apps.spreadsheet" ? "text/csv" : "text/plain";
      const text = f.mimeType?.startsWith("application/vnd.google-apps.") ? await call(`/drive/v3/files/${id}/export?mimeType=${encodeURIComponent(as)}`, { headers: { Accept: as } }) : await call(`/drive/v3/files/${id}?alt=media`, { headers: { Accept: "text/plain" } });
      return `${f.name}\n\n${String(text).slice(0, 8000)}`;
    } },
  { app: "google_drive", name: "docs_create", title: "Create a Google Doc", readOnly: false, description: "Create a new Google Doc in the user's Drive from markdown text.",
    inputSchema: { type: "object", properties: { title: str("document title"), markdown: str("full document content in markdown") }, required: ["title", "markdown"] },
    run: (call, a) => upload(call, String(a.title), "application/vnd.google-apps.document", "text/html; charset=UTF-8", mdHtml(String(a.markdown ?? ""))) },
  { app: "google_drive", name: "sheets_create", title: "Create a Google Sheet", readOnly: false, description: "Create a new Google Sheet in the user's Drive from CSV text (first row = headers).",
    inputSchema: { type: "object", properties: { title: str("sheet title"), csv: str("CSV content") }, required: ["title", "csv"] },
    run: (call, a) => upload(call, String(a.title), "application/vnd.google-apps.spreadsheet", "text/csv; charset=UTF-8", String(a.csv ?? "")) },
];

export const googleToolsFor = (app: GoogleAppId) => GOOGLE_TOOLS.filter((t) => t.app === app);

/** Runs one Google action as the user. Throws "reconnect_required" when Google access must be renewed. */
export async function runGoogleTool(userId: string, tool: GoogleTool, args: Record<string, unknown>): Promise<string> {
  const key = await getConnectionKeyForUser(userId, tool.app);
  if (!key) throw new Error("not_connected");
  const { callAsAppUser, appUserReconnectRequired } = await import("@/integrations/lovable/appUserConnector");
  const { DIRECT_PREFIX, googleAccessToken } = await import("@/lib/appUserConnections.server");
  const direct = key.startsWith(DIRECT_PREFIX) ? await googleAccessToken(key.slice(DIRECT_PREFIX.length)) : null;
  const call: Caller = async (path, init) => {
    if (direct) {
      const host = path.startsWith("/gmail/") ? "https://gmail.googleapis.com" : "https://www.googleapis.com";
      const h: Record<string, string> = { Authorization: `Bearer ${direct}`, ...(init?.headers as Record<string, string> | undefined) };
      if (init?.body && typeof init.body === "string" && !h["Content-Type"]) h["Content-Type"] = "application/json";
      const r = await fetch(host + path, { ...init, headers: h });
      const t = await r.text();
      if (r.status === 401) throw new Error("reconnect_required");
      if (!r.ok) throw new Error(`Google said ${r.status}: ${t.slice(0, 200)}`);
      try { return JSON.parse(t); } catch { return t; }
    }
    const res = await callAsAppUser({ gatewayBaseUrl: GATEWAY_BASE_URL, connectionAPIKey: key, connectorId: tool.app, path, requiredScopes: GOOGLE_SCOPES[tool.app],
      init: { ...init, headers: { ...(init?.body && typeof init.body === "string" && !(init.headers as Record<string, string> | undefined)?.["Content-Type"] ? { "Content-Type": "application/json" } : {}), ...(init?.headers as Record<string, string> | undefined) } } });
    if (await appUserReconnectRequired(res)) throw new Error("reconnect_required");
    const text = await res.text();
    if (!res.ok) throw new Error(`Google said ${res.status}: ${text.slice(0, 200)}`);
    try { return JSON.parse(text); } catch { return text; }
  };
  return (await tool.run(call, args as Record<string, any>)).slice(0, 9000);
}
