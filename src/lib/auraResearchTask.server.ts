import type { RequestUser } from "./requestAuth.server";
import { researchChatEvidence, type ResearchOptions } from "./chatAgent.server";
import { parseResearchCheckpoint, type ResearchCheckpointType } from "./auraResearchCheckpoint";

/** Trusted, immutable research skill. Models cannot grant capabilities or install executable skills. */
export const RESEARCH_SKILL = Object.freeze({ id:"research", version:1, scopes:["public.search","evidence.assess"] as const, maxSearches:2 });
export async function researchTaskHash(query:string,tier:"lite"|"ultra",deep:boolean) {
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify([RESEARCH_SKILL.version,query.normalize("NFKC").trim().replace(/\s+/g," "),tier,deep])));
  return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,"0")).join("");
}

/** A verified caller is mandatory; privileged writes protect completion/checkpoints from client forgery. */
export async function runDurableResearch(user:RequestUser, opts:ResearchOptions, onTask:(id:string,resumed:boolean)=>void) {
  opts.signal.throwIfAborted();
  const {supabaseAdmin:store}=await import("@/integrations/supabase/client.server");
  const hash=await researchTaskHash(opts.query,opts.tier,Boolean(opts.deep));
  const {data:started,error:startError}=await store.rpc("start_aura_research",{p_user:user.userId,p_hash:hash,p_query:opts.query.slice(0,380),p_tier:opts.tier,p_deep:Boolean(opts.deep)});
  const task=started?.[0];
  if(startError||!task) throw new Error("Research could not be saved. Please retry.");
  // Short-lived public evidence reuse makes completed/late-disconnect retries idempotent without re-searching.
  if(task.status==="completed"&&task.checkpoint!==null) {
    const saved=parseResearchCheckpoint(task.checkpoint);
    onTask(task.id,true);opts.onStage?.({node:"finalize",searches:saved.searches,sources:saved.sources.length,outcome:saved.outcome});
    if(saved.sources.length)opts.onSources?.(saved.sources);
    return {sources:saved.sources,searches:saved.searches,outcome:saved.outcome,gaps:saved.gaps};
  }
  const token=crypto.randomUUID();
  const {data:claimed,error:claimError}=await store.rpc("claim_aura_research",{p_id:task.id,p_user:user.userId,p_token:token});
  const row=claimed?.[0];
  if(claimError||!row) throw new Error("This research is already running. Please wait before retrying.");
  let revision=row.revision;
  let checkpoint:ResearchCheckpointType|undefined;
  try {
    if(row.skill_version!==`research@${RESEARCH_SKILL.version}`) throw new Error("The saved research skill version is unsupported.");
    if(row.checkpoint!==null) checkpoint=parseResearchCheckpoint(row.checkpoint);
    onTask(row.id,Boolean(checkpoint));
    const save=async(state:ResearchCheckpointType,status:"running"|"interrupted"|"completed")=>{
      const validated=parseResearchCheckpoint(state);
      const {data,error}=await store.rpc("checkpoint_aura_research",{p_id:row.id,p_user:user.userId,p_token:token,p_revision:revision,p_checkpoint:validated,p_status:status,p_event:{version:1,kind:"research.checkpoint",node:validated.next,outcome:validated.outcome,searches:validated.searches,sources:validated.sources.length,skill:`research@${RESEARCH_SKILL.version}`}});
      if(error||typeof data!=="number") throw new Error("The saved research changed in another request. Please retry.");
      revision=data;checkpoint=validated;
    };
    const result=await researchChatEvidence({...opts,...(checkpoint?{resume:checkpoint}:{}),checkpoint:state=>save(state,"running")});
    if(checkpoint) await save(result.outcome==="unavailable"?{...checkpoint,next:"assess"}:checkpoint,result.outcome==="unavailable"?"interrupted":"completed");
    if(result.sources.length) opts.onSources?.(result.sources);
    return result;
  } catch(error) {
    // The request still awaits this bounded write; no detached Worker work or false success.
    const saved=checkpoint;
    if(saved) await store.rpc("checkpoint_aura_research",{p_id:row.id,p_user:user.userId,p_token:token,p_revision:revision,p_checkpoint:saved,p_status:"interrupted",p_event:{version:1,kind:"research.interrupted",node:saved.next,searches:saved.searches}});
    else await store.from("aura_research_tasks").update({status:"interrupted",lease_token:null,lease_until:null}).eq("id",row.id).eq("user_id",user.userId).eq("lease_token",token);
    throw error;
  }
}