import { afterEach, describe, expect, it, vi } from "vitest";
import { neuralRerank } from "./auraRerank.server";
afterEach(() => vi.unstubAllEnvs());
const documents = ["తెలుగు సెలవుల విధానం", "invoice INV-2041 due Friday", "policy overview"];
const options = () => ({ query: "INV-2041 due date", documents, text: (row: string) => row, tier: "lite" as const, signal: new AbortController().signal });
describe("hosted neural reranking", () => {
  it("keeps exact source objects and uses only the selected tier key at a fixed nonredirecting host", async () => {
    vi.stubEnv("LITE_COHERE_API_KEY", "lite-test"); vi.stubEnv("COHERE_API_KEY", "ultra-test");
    const fetcher = vi.fn(async () => Response.json({ results: [{ index: 1, relevance_score: .9 }, { index: 0, relevance_score: .2 }, { index: 2, relevance_score: .1 }] }));
    const result = await neuralRerank({ ...options(), fetcher });
    expect(result).toEqual({ documents: [documents[1],documents[0],documents[2]], outcome: "neural" });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.cohere.com/v2/rerank"); expect(init.redirect).toBe("manual");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer lite-test");
  });
  it.each([401,429,500,302])("preserves lexical results when service returns %s", async status => {
    vi.stubEnv("LITE_COHERE_API_KEY", "test");
    expect(await neuralRerank({ ...options(),fetcher: async () => new Response(null,{status}) })).toEqual({ documents, outcome:"unavailable" });
  });
  it.each([
    {results:[{index:0,relevance_score:.5},{index:0,relevance_score:.4},{index:2,relevance_score:.3}]},
    {results:[{index:99,relevance_score:.5},{index:1,relevance_score:.4},{index:2,relevance_score:.3}]},
    {results:[{index:0,relevance_score:2},{index:1,relevance_score:.4},{index:2,relevance_score:.3}]},
    {results:[{index:0,relevance_score:.4}]},
  ])("rejects invalid or incomplete response indexes", async ({results}) => {
    vi.stubEnv("LITE_COHERE_API_KEY", "test");
    expect((await neuralRerank({ ...options(),fetcher:async () => Response.json({results}) })).outcome).toBe("unavailable");
  });
  it("never spends a provider request on silence or a single candidate", async () => {
    const fetcher=vi.fn();
    expect((await neuralRerank({...options(),query:" \n",fetcher})).outcome).toBe("not_needed");
    expect((await neuralRerank({...options(),documents:["one"],fetcher})).outcome).toBe("not_needed"); expect(fetcher).not.toHaveBeenCalled();
  });
  it("does not fall back from missing Lite credential to the Ultra account",async()=>{
    vi.stubEnv("LITE_COHERE_API_KEY", ""); vi.stubEnv("COHERE_API_KEY", "test"); const fetcher=vi.fn();
    expect((await neuralRerank({...options(),fetcher})).outcome).toBe("unconfigured");expect(fetcher).not.toHaveBeenCalled();
  });
  it("propagates cancellation instead of reporting fallback success",async()=>{
    vi.stubEnv("LITE_COHERE_API_KEY", "test");const ctl=new AbortController();
    const job=neuralRerank({...options(),signal:ctl.signal,fetcher:async()=>new Promise(()=>{})});ctl.abort(new Error("Stopped"));
    await expect(job).rejects.toThrow("Stopped");
  });
});