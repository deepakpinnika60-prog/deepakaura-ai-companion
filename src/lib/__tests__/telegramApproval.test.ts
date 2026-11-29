import { expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  handler: undefined as undefined | ((input: { request: Request }) => Promise<Response>),
  api: vi.fn(),
  read: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: { server: { handlers: { POST: typeof mocks.handler } } }) => {
    mocks.handler = options.server.handlers.POST;
    return options;
  },
}));
vi.mock("@/lib/telegram.server", () => ({
  telegramWebhookSecret: async () => "test-secret",
  telegramApi: mocks.api,
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mocks.read }) }) }),
  },
}));

import "@/routes/api/public/telegram/webhook";

it("reads payment while Telegram acknowledgement is still pending and awaits both", async () => {
  vi.stubEnv("TELEGRAM_CHAT_ID", "123");
  let release: (() => void) | undefined;
  const acknowledgement = new Promise<void>((resolve) => { release = resolve; });
  mocks.api.mockImplementation((method: string) => method === "answerCallbackQuery" ? acknowledgement : Promise.resolve({ ok: true }));
  mocks.read.mockResolvedValue({ data: { status: "approved" } });
  const handler = mocks.handler;
  if (!handler) throw new Error("Webhook handler missing");
  const result = handler({ request: new Request("https://example.test/api/public/telegram/webhook", {
    method: "POST",
    headers: { "X-Telegram-Bot-Api-Secret-Token": "test-secret" },
    body: JSON.stringify({ callback_query: { id: "tap", from: { id: 123 }, data: "pay:approve:b2be9f95-2e2c-465f-ad0c-0ca2efd701ef", message: { chat: { id: 123 } } } }),
  }) });
  try {
    await vi.waitFor(() => expect(mocks.read).toHaveBeenCalledOnce());
    expect(mocks.api).toHaveBeenCalledTimes(1);
  } finally {
    release?.();
    vi.unstubAllEnvs();
  }
  expect((await result).status).toBe(200);
});