import { describe, expect, it } from "vitest";
import { summarizeBuilds, summarizeEngines, type BuildRow, type EngineRow } from "./appBuildStats";
import { coderModelList, parseSettings } from "./appSettings";

const build = (outcome: string, extra: Partial<BuildRow> = {}): BuildRow => ({ created_at: "2026-12-16T10:00:00Z", kind: "new", outcome, duration_ms: 60000, repaired: false, issues: 0, prompt_chars: 100, app_chars: 40000, error: null, ...extra });
const call = (model: string, outcome: string, extra: Partial<EngineRow> = {}): EngineRow => ({ created_at: "2026-12-16T10:00:00Z", provider: "gemini", model, task: "code", outcome, total_ms: 20000, ...extra });

describe("admin app builder summary", () => {
  it("counts an app saved with missed checks as delivered but not as clean, and leaves user-stopped builds out of the rate", () => {
    const s = summarizeBuilds([build("ok"), build("ok", { duration_ms: 120000 }), build("issues", { issues: 2, repaired: true }), build("failed", { error: "Response interrupted." }), build("stopped")]);
    expect(s).toMatchObject({ total: 5, ok: 2, issues: 1, failed: 1, stopped: 1, successRate: 75, cleanRate: 50, repaired: 1, medianSeconds: 60 });
    expect(s.topErrors).toEqual([{ error: "Response interrupted.", n: 1 }]);
  });
  it("shows no rate when nothing was judged", () => {
    expect(summarizeBuilds([build("stopped")])).toMatchObject({ successRate: null, cleanRate: null });
    expect(summarizeBuilds([])).toMatchObject({ total: 0, successRate: null, medianSeconds: 0 });
  });
  it("shows a model that only ever failed as 0% with its latest result", () => {
    const rows = summarizeEngines([call("gemini-3-flash-preview", "ok"), call("gemini-3-flash-preview", "interrupted", { created_at: "2026-12-16T11:00:00Z" }), call("gemini-old", "rejected"), call("gemini-old", "rejected")]);
    expect(rows.find(r => r.model === "gemini-old")).toMatchObject({ ok: 0, bad: 2, rate: 0, lastOutcome: "rejected" });
    expect(rows.find(r => r.model === "gemini-3-flash-preview")).toMatchObject({ ok: 1, bad: 1, rate: 50, lastOutcome: "interrupted", medianSeconds: 20 });
  });
});

describe("owner controls for the app builder", () => {
  it("keeps only valid coding model names, in order, without duplicates", () => {
    expect(coderModelList(" gemini-3-flash-preview, GEMINI-flash-latest ,gpt-4, gemini-3-flash-preview, https://evil ")).toEqual(["gemini-3-flash-preview", "gemini-flash-latest"]);
    expect(coderModelList("")).toEqual([]);
  });
  it("leaves every feature on and the built-in engines in use when nothing is saved", () => {
    const s = parseSettings(null);
    expect([s.app_builder_enabled, s.max_enabled, s.operator_enabled, s.images_enabled, s.videos_enabled]).toEqual([true, true, true, true, true]);
    expect(s.coder_models).toBe("");
  });
  it("stores a switch the owner turned off and cleans the engine list", () => {
    const s = parseSettings({ app_builder_enabled: false, images_enabled: "no", coder_models: "gemini-flash-latest, bad name" });
    expect(s.app_builder_enabled).toBe(false);
    expect(s.images_enabled).toBe(true);
    expect(s.coder_models).toBe("gemini-flash-latest");
  });
});
