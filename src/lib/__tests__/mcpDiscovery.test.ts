import { describe, expect, it, vi } from "vitest";
import { listToolsCall } from "../mcpClient.server";

describe("complete plugin action discovery", () => {
  it("keeps actions beyond the first 80 and follows later pages", async () => {
    const call = vi.fn()
      .mockResolvedValueOnce({ tools: Array.from({ length: 81 }, (_, i) => ({ name: `action_${i}` })), nextCursor: "page-2" })
      .mockResolvedValueOnce({ tools: [{ name: "get_me", annotations: { readOnlyHint: true } }] });
    const tools = await listToolsCall(call);
    expect(tools).toHaveLength(82);
    expect(tools[80].name).toBe("action_80");
    expect(tools[81]).toMatchObject({ name: "get_me", readOnly: true });
    expect(call).toHaveBeenNthCalledWith(2, "tools/list", { cursor: "page-2" });
  });
  it("fails explicitly instead of hanging on repeated page cursors", async () => {
    const call = vi.fn().mockResolvedValue({ tools: [], nextCursor: "same" });
    await expect(listToolsCall(call)).rejects.toThrow("repeated its actions page");
    expect(call).toHaveBeenCalledTimes(2);
  });
});