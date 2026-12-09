import { afterEach, describe, expect, it, vi } from "vitest";
import { runResearchGraph, type ResearchGraphOptions, type ResearchStage } from "./auraResearchGraph.server";
import { rankSources } from "./chatAgent.server";

afterEach(() => vi.restoreAllMocks());
const first = { title: "Evidence", url: "https://evidence.org/a", snippet: "solar study" };
const second = { title: "Second", url: "https://evidence.org/b", snippet: "solar study" };
const options = (changes: Partial<ResearchGraphOptions> = {}): ResearchGraphOptions => ({
  query: "solar evidence", signal: new AbortController().signal, search: async () => [first],
  assess: async () => '{"search":null,"gaps":[]}', rank: sources => rankSources(sources, "solar evidence"), ...changes,
});
describe("bounded read-only research graph", () => {
  it("assesses coverage without calling it verified truth", async () => {
    const result = await runResearchGraph(options());
    expect(result).toEqual({ sources: [first], searches: 1, outcome: "assessed", gaps: [] });
  });
  it("has no model work or external lookup for blank input", async () => {
    const search = vi.fn(), assess = vi.fn();
    expect(await runResearchGraph(options({ query: " \n ", search, assess }))).toMatchObject({ searches: 0, outcome: "insufficient" });
    expect(search).not.toHaveBeenCalled(); expect(assess).not.toHaveBeenCalled();
  });
  it("runs one bounded targeted follow-up and never certifies it without assessment", async () => {
    const search = vi.fn().mockResolvedValueOnce([first]).mockResolvedValueOnce([second]);
    const assess = vi.fn(async () => '{"search":"solar counter evidence","gaps":["Independent replication"]}');
    const result = await runResearchGraph(options({ search, assess }));
    expect(search).toHaveBeenCalledTimes(2); expect(assess).toHaveBeenCalledOnce();
    expect(result.sources).toEqual([first, second]); expect(result.outcome).toBe("not_assessed");
    expect(result.gaps).toEqual(["Independent replication"]);
  });
  it("does not reissue a query after case/spacing/Unicode-equivalent repetition", async () => {
    const search = vi.fn(async () => [first]);
    const result = await runResearchGraph(options({ search, assess: async () => '{"search":"ＳＯＬＡＲ  EVIDENCE"}' }));
    expect(search).toHaveBeenCalledOnce(); expect(result.outcome).toBe("insufficient");
  });
  it.each(["not JSON", '{"search":12}', '{"search":null,"gaps":"ok"}'])("keeps evidence but never accepts malformed assessment %s", async raw => {
    const result = await runResearchGraph(options({ assess: async () => raw }));
    expect(result.sources).toEqual([first]); expect(result.outcome).toBe("unavailable");
  });
  it("keeps source ordering deterministic when parallel lookups complete in reverse", async () => {
    const releases: Array<() => void> = [];
    const search = vi.fn(async () => { const i = releases.length; await new Promise<void>(resolve => releases.push(resolve)); return [i === 0 ? first : second]; });
    const assess = vi.fn();
    const job = runResearchGraph(options({ deep: true, search, assess }));
    await vi.waitFor(() => expect(releases).toHaveLength(2));
    releases[1]?.(); releases[0]?.();
    const result = await job;
    expect(result.sources).toEqual([first, second]); expect(result.searches).toBe(2); expect(result.outcome).toBe("not_assessed");
    expect(assess).not.toHaveBeenCalled();
  });
  it("counts the initial shared lookup in its two-search allowance", async () => {
    const search = vi.fn(async () => [second]);
    const result = await runResearchGraph(options({ initialSources: Promise.resolve([first]), deep: true, search }));
    expect(search).toHaveBeenCalledOnce(); expect(result.searches).toBe(2); expect(result.sources).toEqual([first, second]);
  });
  it("keeps completed evidence when a parallel adapter never settles", async () => {
    const search = vi.fn().mockResolvedValueOnce([first]).mockImplementationOnce(() => new Promise(() => {}));
    const result = await runResearchGraph(options({ deep: true, search, budgetMs: 100 }));
    expect(result.sources).toEqual([first]); expect(result.searches).toBe(2); expect(result.outcome).toBe("unavailable");
  });
  it("rejects unsafe URLs before any assessment or source publication", async () => {
    const assess = vi.fn(), onSources = vi.fn();
    const result = await runResearchGraph(options({ search: async () => [{ ...first, url: "javascript:alert(1)" }], assess, onSources }));
    expect(result.sources).toEqual([]); expect(result.outcome).toBe("insufficient"); expect(assess).not.toHaveBeenCalled(); expect(onSources).not.toHaveBeenCalled();
  });
  it("does not report source/graph success after cancellation", async () => {
    const ctl = new AbortController(), onSources = vi.fn();
    const stages: ResearchStage[] = [];
    let release: (() => void) | undefined;
    const search = vi.fn(async () => { await new Promise<void>(resolve => { release = resolve; }); return [first]; });
    const job = runResearchGraph(options({ signal: ctl.signal, search, onSources, onStage: stage => stages.push(stage) }));
    await vi.waitFor(() => expect(search).toHaveBeenCalledOnce());
    ctl.abort(new Error("User stopped"));
    await expect(job).rejects.toThrow("User stopped");
    release?.(); await new Promise(resolve => setTimeout(resolve, 25));
    expect(onSources).not.toHaveBeenCalled(); expect(stages.some(s => s.node === "finalize")).toBe(false);
  });
  it("never turns an offline lookup into a completed research claim", async () => {
    const result = await runResearchGraph(options({ search: async () => { throw new Error("offline"); } }));
    expect(result.outcome).toBe("insufficient"); expect(result.sources).toEqual([]);
  });
});