import { describe, expect, it } from "vitest";
import { isBrowserlessEndpoint } from "./cloudBrowser.server";

describe("cloud browser key safety", () => {
  it("only sends the browser key to Browserless session addresses", () => {
    expect(isBrowserlessEndpoint("https://production-sfo.browserless.io/e/abc/chromium/bql/123")).toBe(true);
    expect(isBrowserlessEndpoint("https://evil.example.com/chromium/bql")).toBe(false);
    expect(isBrowserlessEndpoint("https://browserless.io.evil.com/x")).toBe(false);
    expect(isBrowserlessEndpoint("http://production-sfo.browserless.io/x")).toBe(false);
  });
});
