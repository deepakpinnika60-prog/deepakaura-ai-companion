import { describe, expect, it } from "vitest";
import { shield } from "./auraShield.server";

describe("privacy label boundaries", () => {
  it.each(["Deepak Pinnika", "spinning wheel", "passwordless login", "optimal routing", "CVVCheck", "తెలుగు పాస్‌వర్డ్‌లు"]) ("preserves ordinary words and names: %s", text => {
    expect(shield(text)).toBe(text);
  });
  it.each(["PIN: 1234", "pin=9876", "OTP is 654321", "password: secretvalue", "pwd hunter2", "cvv-789", "పాస్‌వర్డ్: రహస్యం"]) ("still masks labelled secrets: %s", text => {
    expect(shield(text)).toContain("[HIDDEN]");
    expect(shield(text)).not.toContain(text.split(/[\s:=\-]+/u).at(-1));
  });
});
