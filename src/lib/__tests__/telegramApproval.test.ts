import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  handler: undefined as undefined | ((input: { request: Request }) => Promise<Response>),
  api: vi.fn(),
  read: vi.fn(),
  update: vi.fn(),
  subscription: vi.fn(),
  save: vi.fn(),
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
    from: (table: string) => {
      const query = {
        select: () => query,
        update: () => query,
        eq: () => query,
        maybeSingle: table === "aura_subscriptions" ? mocks.subscription : mocks.read,
        then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => mocks.update().then(resolve, reject),
        upsert: mocks.save,
      };
      return query;
    },
  },
}));

import "@/routes/api/public/telegram/webhook";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("TELEGRAM_CHAT_ID", "123");
  mocks.api.mockResolvedValue({ ok: true });
  mocks.read.mockResolvedValue({ data: { status: "pending", user_id: "owner", plan: "ultra" } });
  mocks.update.mockResolvedValue({ error: null });
  mocks.subscription.mockResolvedValue({ data: null, error: null });
  mocks.save.mockResolvedValue({ error: null });
});
afterEach(() => vi.unstubAllEnvs());

function approve() {
  const handler = mocks.handler;
  if (!handler) throw new Error("Webhook handler missing");
  return handler({ request: new Request("https://example.test/api/public/telegram/webhook", {
    method: "POST",
    headers: { "X-Telegram-Bot-Api-Secret-Token": "test-secret" },
    body: JSON.stringify({ callback_query: { id: "tap", from: { id: 123 }, data: "pay:approve:b2be9f95-2e2c-465f-ad0c-0ca2efd701ef", message: { chat: { id: 123 }, message_id: 1, text: "Payment" } } }),
  }) });
}

it("shows progress before payment writes finish and only confirms after subscription save", async () => {
  let release: (() => void) | undefined;
  mocks.update.mockImplementation(() => new Promise((resolve) => { release = () => resolve({ error: null }); }));
  const result = approve();
  try {
    await vi.waitFor(() => expect(mocks.update).toHaveBeenCalledOnce());
    expect(mocks.subscription).toHaveBeenCalledOnce();
    expect(mocks.api.mock.calls.filter(([method]) => method === "editMessageText")).toHaveLength(1);
    expect(mocks.save).not.toHaveBeenCalled();
  } finally {
    release?.();
  }
  expect((await result).status).toBe(200);
  expect(mocks.save).toHaveBeenCalledOnce();
  expect(mocks.save.mock.invocationCallOrder[0]).toBeLessThan(mocks.api.mock.invocationCallOrder.at(-1) ?? 0);
});

it("does not confirm approval when subscription save fails", async () => {
  mocks.save.mockResolvedValue({ error: { message: "unavailable" } });
  expect((await approve()).status).toBe(500);
  expect(mocks.api.mock.calls.filter(([method]) => method === "editMessageText")).toHaveLength(1);
});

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