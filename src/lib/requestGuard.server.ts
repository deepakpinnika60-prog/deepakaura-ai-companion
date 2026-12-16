import { z } from "zod";

/**
 * Request size guard for API routes. Oversized or invalid bodies are read as
 * an empty object, so handlers fall into their normal "missing input" path
 * instead of forwarding huge payloads to paid AI providers.
 */
export const BODY_LIMITS = { small: 64 * 1024, media: 8 * 1024 * 1024 } as const;

export function isTooLarge(bytes: number, max: number): boolean {
  return !Number.isFinite(bytes) || bytes > max;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function readJson(request: Request, max: number = BODY_LIMITS.small): Promise<any> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared && isTooLarge(declared, max)) return {};
  try {
    const text = await request.text();
    if (isTooLarge(new TextEncoder().encode(text).length, max)) return {};
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}

/** Keep only the latest messages and trim very long ones before they reach a provider. */
export function capHistory<T extends { content?: unknown }>(messages: T[], maxMessages = 40, maxChars = 32000): T[] {
  return messages.slice(-maxMessages).map((m) =>
    typeof m.content === "string" && m.content.length > maxChars ? { ...m, content: m.content.slice(0, maxChars) } : m,
  );
}

const ADMIN_EMAILS = ["justdeepak000@gmail.com"];

/** True only when the bearer token belongs to a signed-in admin (validated with the auth server). */
export async function isAdminRequest(request: Request): Promise<boolean> {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return false;
  try {
    const { createClient } = await import("@supabase/supabase-js");
    const sb = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data } = await sb.auth.getUser(token);
    return ADMIN_EMAILS.includes((data.user?.email ?? "").toLowerCase());
  } catch {
    return false;
  }
}

/** Validate chat before compression, authentication or allowance accounting.
 * Client history is conversation data, never a privileged system instruction.
 */
export const ChatRequest = z.object({
  messages: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.union([z.string().max(180000), z.array(z.discriminatedUnion("type", [
      z.object({ type: z.literal("text"), text: z.string().max(180000) }),
      z.object({ type: z.literal("image_url"), image_url: z.object({ url: z.string().max(8000000).refine(url => /^https:\/\//i.test(url) || /^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(url)) }) }),
    ])).min(1).max(12)]),
  })).min(1).max(200).refine(messages => messages.some(m => m.role === "user" && (typeof m.content === "string" ? m.content.trim().length > 0 : m.content.some(c => c.type === "image_url" || c.text.trim().length > 0))), "Message missing."),
  mode: z.string().max(40).optional(), persona: z.string().max(100).optional(),
  customInstructions: z.string().max(8000).optional(),
  memories: z.array(z.string().max(4000)).max(200).optional(),
  knowledge: z.array(z.object({ source: z.string().max(500).optional(), content: z.string().max(180000).optional() })).max(24).optional(),
  library: z.boolean().optional(),
  grounding: z.boolean().optional(), incognito: z.boolean().optional(), voice: z.boolean().optional(),
  stream: z.boolean().optional(), intelligentUI: z.boolean().optional(), thinking: z.boolean().optional(), appBuild: z.boolean().optional(), appTests: z.array(z.unknown()).max(4).optional(),
  auraModel: z.enum(["AURA Lite", "AURA Ultra", "AURA Flash"]).optional(),
  projectId: z.string().uuid().optional(),
  dataInput: z.object({ path: z.string().min(1).max(1000), name: z.string().min(1).max(200) }).optional(),
});
