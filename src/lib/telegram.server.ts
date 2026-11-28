export function telegramToken(): string | undefined {
  return process.env.TELEGRAM_BOT_TOKEN?.replace("Glb_", "GIb_");
}

export type InlineButton = { text: string; callback_data: string };

/** Calls any Telegram Bot API method. Returns parsed JSON or null on failure. */
export async function telegramApi(method: string, body: Record<string, unknown>): Promise<any | null> {
  const token = telegramToken();
  if (!token) return null;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(6000),
    });
    return await r.json();
  } catch {
    return null;
  }
}

export async function sendTelegram(text: string, keyboard?: InlineButton[][]): Promise<boolean> {
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!chat) return false;
  const res = await telegramApi("sendMessage", {
    chat_id: chat,
    text: text.slice(0, 4000),
    disable_web_page_preview: true,
    ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}),
  });
  return !!res?.ok;
}

/** Secret Telegram echoes in X-Telegram-Bot-Api-Secret-Token; derived from the bot token. */
export async function telegramWebhookSecret(): Promise<string | null> {
  const token = telegramToken();
  if (!token) return null;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`aura-tg-webhook:${token}`));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
