// Chat website is chatbot-only: hide any full web page the model still writes.
const NOTE = "\n\n> 🖥️ Website / app building is only available in **AURA Studio** (desktop app). I can help you plan pages, features and content here.\n";
export function stripSiteCode(text: string): string {
  if (!text) return text;
  let out = text.replace(/```(?:html|htm|xml|jsx|tsx)?\s*\n[\s\S]*?(?:<!doctype html|<html[\s>])[\s\S]*?(?:```|$)/gi, NOTE);
  // unfenced full page
  out = out.replace(/<!doctype html[\s\S]*?(<\/html>|$)/gi, NOTE);
  out = out.replace(/(^|\n)<html[\s>][\s\S]*?(<\/html>|$)/gi, NOTE);
  return out.replace(new RegExp(`(${NOTE.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*){2,}`, "g"), NOTE);
}
