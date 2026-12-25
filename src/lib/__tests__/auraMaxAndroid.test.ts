import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});
describe("separate MAX Android identity", () => {
  it("keeps AURA unchanged by default", async () => {
    vi.stubEnv("CAP_APP_VARIANT", "");
    const { default: config } = await import("../../../capacitor.config");
    expect(config.appId).toBe("com.jarvis.voiceassistant");
    expect(config.appName).toBe("AURA");
  });
  it("uses MAX's own identity and published workspace for the MAX job", async () => {
    vi.stubEnv("CAP_APP_VARIANT", "max");
    vi.stubEnv("CAP_SERVER_URL", "https://deepakaura-ai-companion.lovable.app/max");
    const { default: config } = await import("../../../capacitor.config");
    expect(config.appId).toBe("com.neuron.max");
    expect(config.appName).toBe("MAX");
    expect(config.server?.url).toBe("https://deepakaura-ai-companion.lovable.app/max");
  });
});
