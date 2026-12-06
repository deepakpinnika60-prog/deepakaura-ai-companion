import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  handler: undefined as undefined | ((input: { request: Request }) => Promise<Response>),
  auth: vi.fn(), owner: vi.fn(), data: vi.fn(), from: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: { server: { handlers: { POST: typeof mocks.handler } } }) => {
  mocks.handler = options.server.handlers.POST; return options;
} }));
vi.mock("./requestAuth.server", () => ({ getRequestUser: mocks.auth, signInRequired: () => Response.json({ error: "Sign in" }, { status: 401 }) }));
import "../routes/api/app-data";
const appId = "b2be9f95-2e2c-465f-ad0c-0ca2efd701ef";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.owner.mockResolvedValue({ data: { id: appId }, error: null });
  mocks.data.mockResolvedValue({ data: { value: { amount: 125 } }, error: null });
  mocks.from.mockImplementation((name: string) => {
    const query = { select: () => query, eq: vi.fn(() => query), maybeSingle: name === "aura_canvases" ? mocks.owner : mocks.data };
    return query;
  });
  mocks.auth.mockResolvedValue({ userId: "owner", sb: { from: mocks.from } });
});
afterEach(() => vi.clearAllMocks());
async function read() {
  if (!mocks.handler) throw new Error("Missing data route");
  return mocks.handler({ request: new Request("https://aura.test/api/app-data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "get", appId, key: "expense" }) }) });
}
it("rejects signed-out requests before reading any app data", async () => {
  mocks.auth.mockResolvedValue(null);
  expect((await read()).status).toBe(401); expect(mocks.from).not.toHaveBeenCalled();
});
it("rejects another owner's app before reaching app records", async () => {
  mocks.owner.mockResolvedValue({ data: null, error: null });
  expect((await read()).status).toBe(404);
  expect(mocks.from.mock.calls.map(([name]) => name)).toEqual(["aura_canvases"]);
});
it("reads the actual stored JSON only after owner verification", async () => {
  const response = await read(); expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ result: { amount: 125 } });
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
});