/**
 * Turns raw error text into a plain-language Telegram alert for Deepak:
 * what happened, who it hit, where, and what to do. Pure — shared by alerts and tests.
 */

export type Explained = { title: string; what: string; todo: string; level: "urgent" | "check" | "info" };

const PAGES: [RegExp, string][] = [
  [/^\/max/, "MAX"],
  [/^\/meetings/, "Meetings"],
  [/^\/admin/, "Admin panel"],
  [/^\/desktop/, "Desktop page"],
  [/^\/download/, "Download page"],
  [/^\/privacy/, "Privacy page"],
  [/^\/api\//, "Server"],
  [/^\/?$/, "Home chat"],
];

/** "/max" → "MAX", "/" → "Home chat". */
export function pageName(route?: string): string {
  const r = (route ?? "").split("?")[0] ?? "";
  for (const [re, name] of PAGES) if (re.test(r)) return name;
  return r || "Unknown screen";
}

const FEATURES: [RegExp, string][] = [
  [/\/api\/max/, "MAX task"],
  [/\/api\/meetings/, "meeting join"],
  [/\/api\/mcp/, "Plugins"],
  [/\/api\/jarvis-chat|\/api\/chat/, "chat answer"],
  [/\/api\/generate-image/, "image making"],
  [/\/api\/auth-otp/, "login code email"],
  [/\/api\/operator/, "Web Operator"],
  [/\/api\/live-token/, "Live voice"],
  [/\/api\/public\/error-report/, "error reporting"],
];

function feature(msg: string): string {
  for (const [re, name] of FEATURES) if (re.test(msg)) return name;
  return "the app";
}

/** Platform-internal noise (preview analytics/auth helpers) that Deepak can't act on. */
export function isNoise(message: string): boolean {
  return /\/__l5e\//.test(message) || /Write something first/i.test(message);
}

export function explainError(message: string): Explained {
  const m = message || "";
  const f = feature(m);
  const code = Number(/\b(\d{3})\b/.exec(m)?.[1] ?? 0);
  if (/Failed to fetch dynamically imported module/i.test(m))
    return { level: "info", title: "Old app version on the user's screen", what: "You published a new version while this user had the app open, so a page part couldn't load.", todo: "Nothing to fix — it works after they refresh." };
  if (/hydrat/i.test(m))
    return { level: "info", title: "Small display mismatch", what: "The page showed slightly different content on first load (usually time or browser settings).", todo: "No action needed unless the user says the screen looked broken." };
  if (/Unexpected end of JSON|is not valid JSON/i.test(m))
    return { level: "check", title: `${cap(f)} got an empty reply`, what: "The server stopped before sending an answer (time limit or a crash).", todo: "Try the same thing yourself; if it repeats, tell me the screen and time." };
  if (/Network error|Failed to fetch|NetworkError|Load failed/i.test(m))
    return { level: "info", title: `User's internet dropped during ${f}`, what: "The phone/laptop couldn't reach AURA (weak network, app in background or offline).", todo: "No action needed unless many users get this at the same time." };
  if (code === 431)
    return { level: "check", title: `${cap(f)} request too large`, what: "The browser sent too much login data in one request, so it was refused before AURA saw it.", todo: "Ask the user to sign out and sign in again. If it keeps coming, tell me." };
  if (code === 401)
    return { level: "info", title: `Sign-in needed for ${f}`, what: "The user's login had expired or they weren't signed in.", todo: "No action — they just need to sign in again." };
  if (code === 403)
    return { level: "info", title: `Free user tried ${f}`, what: "This feature needs AURA Ultra and the user isn't on it, so the upgrade popup was shown.", todo: "No action — possible new customer." };
  if (code === 409 || code === 429 || /used today|free (uses|limit)/i.test(m))
    return { level: "info", title: `User reached a limit on ${f}`, what: "They hit the free daily limit or something was already running.", todo: "No action — they can try tomorrow or upgrade." };
  if (code === 402 || /out of tokens|top up|quota|credits/i.test(m))
    return { level: "urgent", title: `${cap(f)} account is out of credit`, what: "A paid service behind this feature has no balance left, so users can't use it.", todo: "Top up that service's account." };
  if (code === 400)
    return { level: "info", title: `Wrong input for ${f}`, what: "The user sent something AURA can't use (for example a wrong link or empty box).", todo: "No action — they were shown what to fix." };
  if (code === 503)
    return { level: "check", title: `${cap(f)} is busy or switched off`, what: "A service behind this feature was unavailable for a moment.", todo: "If it repeats for 10+ minutes, check that service's key and status." };
  if (code >= 500)
    return { level: "urgent", title: `${cap(f)} crashed on the server`, what: "AURA's server hit a bug while handling this.", todo: "Try it yourself; if it fails, send me this alert and I'll fix it." };
  if (/is for AURA Ultra/i.test(m))
    return { level: "info", title: "Free user saw the Ultra popup", what: "They tried an Ultra-only feature.", todo: "No action — possible new customer." };
  if (/Task not found/i.test(m))
    return { level: "info", title: "MAX task already deleted", what: "The user opened a task that no longer exists.", todo: "No action needed." };
  return { level: "check", title: "Something went wrong in AURA", what: "An unexpected error happened on the user's screen.", todo: "If you see this again for the same screen, send me this alert." };
}

function cap(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1); }

const BADGE: Record<Explained["level"], string> = { urgent: "🔴 Needs you now", check: "🟠 Please check", info: "🟢 FYI — usually no action" };

/** Full Telegram text. The raw technical line stays last for when I'm asked to fix it. */
export function alertText(d: { message: string; route?: string; email?: string; name?: string; when: string }): string {
  const e = explainError(d.message);
  const who = d.email ? `${d.name ? `${d.name} · ` : ""}${d.email}` : "Signed-out visitor";
  return [
    `${BADGE[e.level]}`,
    `⚠️ ${e.title}`,
    `👤 Who: ${who}`,
    `📍 Where: ${pageName(d.route)}`,
    `💬 What happened: ${e.what}`,
    `✅ What to do: ${e.todo}`,
    `🕒 ${d.when}`,
    `\n🔧 Technical (for fixing): ${d.message.slice(0, 300)}`,
  ].join("\n");
}

/** Plain alert for an AI/image provider failure; chat switches providers automatically. */
export function providerAlertText(d: { kind: "AI" | "image"; provider: string; status: number; when: string; detail?: string }): string {
  const all = d.provider === "ALL";
  const why = d.status === 429 ? "used up its free limit for now" : d.status === 401 || d.status === 403 ? "has a wrong or expired key" : d.status >= 500 ? "is having its own server problems" : "didn't respond";
  const what = all
    ? `Every ${d.kind === "AI" ? "AI" : "image"} provider failed — users are getting errors right now.`
    : `${d.provider} ${why}. AURA switched to the next provider automatically, so users still get answers.`;
  const todo = all
    ? "Check your keys in Admin → AI Fleet now."
    : d.status === 401 || d.status === 403 ? `Replace the ${d.provider} key in Admin → AI Fleet.` : "No action unless this keeps coming every hour.";
  return [
    all ? "🔴 Needs you now" : d.status === 401 || d.status === 403 ? "🟠 Please check" : "🟢 FYI — usually no action",
    `⚠️ ${d.kind === "AI" ? "Chat" : "Image"} provider problem: ${all ? "all providers down" : d.provider}`,
    `💬 What happened: ${what}`,
    `✅ What to do: ${todo}`,
    `🕒 ${d.when}`,
    d.detail ? `\n🔧 Technical: ${d.status || "-"} ${d.detail.slice(0, 200)}` : "",
  ].filter(Boolean).join("\n");
}
