import { describe, expect, it } from "vitest";
import { appDataCall, appDataInput } from "./appData";
const appId = "b2be9f95-2e2c-465f-ad0c-0ca2efd701ef";
describe("private generated-app data", () => {
  it("always binds a frame request to the runner app, ignoring a forged app ID", () => {
    expect(appDataCall(appId, { action: "get", key: "expenses", appId: "c8828f19-3928-4773-b360-77296eb7e0f7" }))
      .toEqual({ action: "get", key: "expenses", appId });
  });
  it("accepts JSON CRUD but rejects code and oversized records", () => {
    expect(appDataInput.safeParse({ action: "set", appId, key: "expenses", value: [{ amount: 125 }] }).success).toBe(true);
    expect(appDataInput.safeParse({ action: "set", appId, key: "expenses", value: () => 1 }).success).toBe(false);
    expect(appDataInput.safeParse({ action: "set", appId, key: "expenses", value: "x".repeat(102401) }).success).toBe(false);
  });
  it("does not allow arbitrary SQL or an empty data key", () => {
    expect(appDataCall(appId, { action: "sql", key: "x" })).toBeNull();
    expect(appDataCall(appId, { action: "get", key: " " })).toBeNull();
  });
});