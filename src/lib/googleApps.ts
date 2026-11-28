/** Google products each AURA user can connect to MAX (browser-safe: names and ids only). */
export const GOOGLE_APPS = [
  { id: "google_mail", name: "Gmail", hint: "Read, draft and send email" },
  { id: "google_calendar", name: "Google Calendar", hint: "See and add events" },
  { id: "google_drive", name: "Google Drive", hint: "Find files, read Docs & Sheets, save new ones" },
] as const;
export type GoogleAppId = (typeof GOOGLE_APPS)[number]["id"];
export const isGoogleApp = (v: string): v is GoogleAppId => GOOGLE_APPS.some((a) => a.id === v);
export const googleAppName = (id: string) => GOOGLE_APPS.find((a) => a.id === id)?.name ?? id;
