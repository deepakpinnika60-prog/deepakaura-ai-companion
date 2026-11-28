// Spotting "send an email" requests in ordinary chat, so they go out from the user's own Gmail.

const ADDRESS = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const SEND_WORDS = /\b(send|mail|e-?mail|write|drop|message|tell|inform|pampu|pampinchu|pampi)\b|పంపు|పంపించు|పంపి|మెయిల్/i;

/** Email addresses written in the message, in order, without duplicates. */
export function addressesIn(text: string): string[] {
  return [...new Set((text.match(ADDRESS) ?? []).map((a) => a.replace(/[.,;:]+$/, "").toLowerCase()))];
}

/** True when the message asks AURA to send an email to an address it names. */
export function wantsEmail(text: string): boolean {
  const t = text.trim();
  if (/^@gmail\b/i.test(t)) return addressesIn(t).length > 0;
  return addressesIn(t).length > 0 && SEND_WORDS.test(t.replace(ADDRESS, " "));
}
