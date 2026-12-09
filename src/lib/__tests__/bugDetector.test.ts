import { describe, expect, it } from "vitest";
import { classifyError, normalizeMessage } from "../bugDetector";

describe("bug detector grouping", () => {
  it("groups the same failure across different ids, numbers and emails", () => {
    const a = classifyError({ message: "Request failed 500: POST /api/max/3f2a9c1e-1111-4222-8333-444455556666", source: "request", route: "/max" });
    const b = classifyError({ message: "Request failed 500: POST /api/max/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", source: "request", route: "/max" });
    expect(a.fingerprint).toBe(b.fingerprint);
  });
  it("keeps HTTP status codes so a 500 and a 503 stay separate issues", () => {
    expect(normalizeMessage("Request failed 500 after 1234 ms")).toBe("Request failed 500 after <n> ms");
    const a = classifyError({ message: "Request failed 500: GET /api/x", source: "request" });
    const b = classifyError({ message: "Request failed 503: GET /api/x", source: "request" });
    expect(a.fingerprint).not.toBe(b.fingerprint);
  });
  it("separates the same message on different screens", () => {
    const a = classifyError({ message: "Cannot read properties of undefined", source: "window", route: "/max" });
    const b = classifyError({ message: "Cannot read properties of undefined", source: "window", route: "/meetings" });
    expect(a.fingerprint).not.toBe(b.fingerprint);
  });
});

describe("bug detector severity and expected behaviour", () => {
  it("reports provider quotas and bad credentials even when user-facing codes match expected limits", () => {
    for (const code of [401,403,429]) {
      const result = classifyError({ message: `Provider rejected ${code}`, source: "provider" });
      expect(result.expected).toBe(false); expect(result.severity).toBe("high");
    }
  });
  it("does not hide hydration crashes or explicitly severe network failures", () => {
    expect(classifyError({ message: "Hydration failed", source: "window" }).expected).toBe(false);
    expect(classifyError({ message: "Network error", source: "network", severity: "critical" }).expected).toBe(false);
  });
  it("treats sign-in, daily limits and user input as expected, not bugs", () => {
    expect(classifyError({ message: "Request failed 401: POST /api/stt", source: "request" }).expected).toBe(true);
    expect(classifyError({ message: "Request failed 429: POST /api/jarvis-chat", source: "request" }).expected).toBe(true);
    expect(classifyError({ message: "Network error: /api/chat — TypeError: Failed to fetch", source: "network" }).expected).toBe(true);
  });
  it("rates a screen crash critical and a server 500 high", () => {
    expect(classifyError({ message: "x is not a function", source: "page-crash", route: "/" }).severity).toBe("critical");
    expect(classifyError({ message: "Request failed 500: POST /api/max", source: "request" }).severity).toBe("high");
  });
  it("never treats a failed health check or voice-quality signal as expected", () => {
    const h = classifyError({ message: "AURA Live setup rejected (400)", source: "health", severity: "critical" });
    expect(h.expected).toBe(false);
    expect(h.severity).toBe("critical");
    expect(h.category).toBe("health");
    const v = classifyError({ message: "Live voice: reply switched script (telugu → devanagari)", source: "voice-quality" });
    expect(v.expected).toBe(false);
    expect(v.category).toBe("voice");
  });
});
