import { beforeEach,describe,expect,it,vi } from "vitest";
const mocks=vi.hoisted(()=>({rpc:vi.fn(),research:vi.fn(),from:vi.fn()}));
vi.mock("@/integrations/supabase/client.server",()=>({supabaseAdmin:{rpc:mocks.rpc,from:mocks.from}}));
vi.mock("./chatAgent.server",()=>({researchChatEvidence:mocks.research}));
import { runDurableResearch, researchTaskHash } from "./auraResearchTask.server";
import type { RequestUser } from "./requestAuth.server";
import type { ResearchCheckpointType } from "./auraResearchCheckpoint";
const state:ResearchCheckpointType={version:1,next:"assess",query:"solar evidence",queries:["solar evidence"],searches:1,sources:[{title:"Study",url:"https://example.org/study",snippet:"solar data"}],outcome:"not_assessed",gaps:[]};
const user={userId:"owner",sb:{},email:"test",token:"test"} as RequestUser;
const options=()=>({query:"solar evidence",tier:"lite" as const,signal:new AbortController().signal,status:vi.fn()});
const row={id:"task",revision:0,skill_version:"research@1",checkpoint:state};
beforeEach(()=>{vi.clearAllMocks();mocks.rpc.mockResolvedValue({data:[row],error:null});});
describe("private durable research",()=>{
  it("does not invoke a provider when another request holds the task lease",async()=>{
    mocks.rpc.mockResolvedValueOnce({data:[row]}).mockResolvedValueOnce({data:[]});
    await expect(runDurableResearch(user,options(),vi.fn())).rejects.toThrow("already running");expect(mocks.research).not.toHaveBeenCalled();
  });
  it("reuses stored evidence and writes revision-bound checkpoints before completion",async()=>{
    mocks.rpc.mockResolvedValueOnce({data:[row]}).mockResolvedValueOnce({data:[row]}).mockResolvedValueOnce({data:1}).mockResolvedValueOnce({data:2});
    mocks.research.mockImplementationOnce(async(opts)=>{expect(opts.resume).toEqual(state);await opts.checkpoint({...state,next:"finalize",outcome:"assessed"});return{sources:state.sources,searches:1,outcome:"assessed",gaps:[]};});
    const onTask=vi.fn();await runDurableResearch(user,options(),onTask);
    expect(onTask).toHaveBeenCalledWith("task",true);
    expect(mocks.rpc.mock.calls[2]?.[1]).toMatchObject({p_user:"owner",p_revision:0,p_status:"running"});
    expect(mocks.rpc.mock.calls[3]?.[1]).toMatchObject({p_user:"owner",p_revision:1,p_status:"completed"});
  });
  it("saves an unavailable assessment as retryable, never completed",async()=>{
    mocks.rpc.mockResolvedValueOnce({data:[row]}).mockResolvedValueOnce({data:[row]}).mockResolvedValueOnce({data:1});
    mocks.research.mockResolvedValueOnce({sources:state.sources,searches:1,outcome:"unavailable",gaps:["quota"]});
    await runDurableResearch(user,options(),vi.fn());
    expect(mocks.rpc.mock.calls[2]?.[1]).toMatchObject({p_status:"interrupted",p_checkpoint:{next:"assess",searches:1}});
  });
  it("hashes equivalent Unicode queries consistently but keeps tiers and modes separate",async()=>{
    expect(await researchTaskHash("ＳＯＬＡＲ   data","lite",false)).toBe(await researchTaskHash("SOLAR data","lite",false));
    expect(await researchTaskHash("solar data","lite",false)).not.toBe(await researchTaskHash("solar data","ultra",false));
    expect(await researchTaskHash("solar data","lite",false)).not.toBe(await researchTaskHash("solar data","lite",true));
  });
  it("reuses freshly completed evidence after a late disconnect without a second lease or provider call",async()=>{
    mocks.rpc.mockResolvedValueOnce({data:[{...row,status:"completed",checkpoint:{...state,next:"finalize",outcome:"assessed"}}]});
    const onTask=vi.fn();const result=await runDurableResearch(user,options(),onTask);
    expect(result).toMatchObject({sources:state.sources,searches:1,outcome:"assessed"});
    expect(onTask).toHaveBeenCalledWith("task",true);expect(mocks.rpc).toHaveBeenCalledOnce();expect(mocks.research).not.toHaveBeenCalled();
  });
});