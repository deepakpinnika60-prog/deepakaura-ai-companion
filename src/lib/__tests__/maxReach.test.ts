import { describe, expect, it } from "vitest";
import { parseActionPlan, webhookTarget } from "@/lib/maxCore";
import { signLink, verifyLink } from "@/lib/maxAlerts.server";

describe("MAX send-to webhooks", () => {
  it("accepts real Slack and Teams webhook links", () => {
    expect(webhookTarget("https://hooks.slack.com/services/T0/B0/xyz")).toBe("slack");
    expect(webhookTarget("https://acme.webhook.office.com/webhookb2/abc")).toBe("teams");
    expect(webhookTarget("https://prod-12.westus.logic.azure.com/workflows/abc")).toBe("teams");
  });
  it("refuses any other address so MAX can't be used to call internal or random sites", () => {
    expect(webhookTarget("http://hooks.slack.com/services/a")).toBeNull();
    expect(webhookTarget("https://hooks.slack.com.evil.com/services/a")).toBeNull();
    expect(webhookTarget("https://user:pw@hooks.slack.com/services/a")).toBeNull();
    expect(webhookTarget("https://169.254.169.254/latest")).toBeNull();
  });
});

describe("MAX app actions", () => {
  const apps = [{ name: "GitHub", tools: ["create_issue", "create_repository"] }];
  it("keeps only real connected apps and their changing actions, at most 3", () => {
    const raw = '[{"app":"github","tool":"create_issue","why":"Track it"},{"app":"Slack","tool":"post"},{"app":"GitHub","tool":"delete_everything"},{"app":"GitHub","tool":"create_issue"}]';
    expect(parseActionPlan(raw, apps)).toEqual([{ app: "GitHub", tool: "create_issue", why: "Track it" }]);
  });
});

describe("MAX Telegram alert link", () => {
  const uid = "70a45dda-ad74-43c4-b2dd-a489e894d503";
  it("links back to the same account and fits Telegram's 64-character limit", async () => {
    const code = await signLink(uid, "k", 0);
    expect(code.length).toBeLessThanOrEqual(64);
    expect(await verifyLink(code, "k", 0)).toBe(uid);
  });
  it("rejects a tampered or expired code", async () => {
    const code = await signLink(uid, "k", 0);
    expect(await verifyLink(code.replace(/^7/, "8"), "k", 0)).toBeNull();
    expect(await verifyLink(code, "k", 31 * 60_000)).toBeNull();
  });
});
