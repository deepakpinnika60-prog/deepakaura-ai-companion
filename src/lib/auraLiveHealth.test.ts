import { describe, expect, it, vi } from "vitest";
import { probeLiveReadiness } from "./auraLiveHealth.server";
import type { mintLiveToken } from "./auraLiveKeys.server";
const credentials = [{ slot: "primary", key: "test-a" }, { slot: "backup", key: "test-b" }, { slot: "third", key: "test-c" }];
describe("Live health credential parity", () => {
  it("tests fallback sockets when primary tokens mint but their sockets are quota-blocked", async () => {
    const mint = vi.fn<typeof mintLiveToken>(async slots => ({ token: `token-${slots[0]?.slot}`, failed: [] }));
    const open = vi.fn().mockResolvedValueOnce("closed 1011 RESOURCE_EXHAUSTED").mockResolvedValueOnce("ok");
    expect(await probeLiveReadiness(credentials, {}, new AbortController().signal, open, mint)).toBe("voice session opened on backup");
    expect(mint).toHaveBeenCalledTimes(2); expect(open).toHaveBeenCalledTimes(2);
  });
  it("keeps all-key quota failure visible without storing tokens or secret values", async () => {
    const mint = vi.fn<typeof mintLiveToken>(async () => ({ token: "private-ephemeral", failed: [] }));
    const open = vi.fn(async () => "closed 1011 RESOURCE_EXHAUSTED private-ephemeral");
    await expect(probeLiveReadiness(credentials, {}, new AbortController().signal, open, mint)).rejects.toThrow("primary: quota; backup: quota; third: quota");
    expect(open).toHaveBeenCalledTimes(3);
  });
  it("stops invalid setup instead of spending all keys", async () => {
    const mint = vi.fn<typeof mintLiveToken>(async () => ({ failed: ["primary"], fatal: true })), open = vi.fn();
    await expect(probeLiveReadiness(credentials, {}, new AbortController().signal, open, mint)).rejects.toThrow("configuration");
    expect(mint).toHaveBeenCalledOnce(); expect(open).not.toHaveBeenCalled();
  });
});