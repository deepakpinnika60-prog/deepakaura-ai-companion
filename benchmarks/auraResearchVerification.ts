// Local controlled-source test with a real database and real assessment provider; not a public API.
import {readFile} from "node:fs/promises";
import {createClient} from "@supabase/supabase-js";
import {ensureVaultKeys} from "../src/lib/vault.server";
import {runDurableResearch} from "../src/lib/auraResearchTask.server";
import type {RequestUser} from "../src/lib/requestAuth.server";
await ensureVaultKeys();
const session=JSON.parse(await readFile("/root/.cache/lovable-auth/session.json","utf8")) as {access_token:string;user_id:string};
const url=process.env["SUPABASE_URL"],key=process.env["SUPABASE_PUBLISHABLE_KEY"];
if(!url||!key||!session.access_token)throw new Error("Local test configuration missing");
const sb=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:`Bearer ${session.access_token}`},fetch:(input,init)=>{const headers=new Headers(init?.headers);headers.set("apikey",key);return fetch(input,{...init,headers})}}});
const {data:identity,error}=await sb.auth.getUser(session.access_token);
if(error||identity.user?.id!==session.user_id)throw new Error("Test session not verified");
const user:RequestUser={userId:session.user_id,sb,email:identity.user.email??"",token:session.access_token};
const query="According to public HTTP documentation, which HTTP request header performs ETag-based conditional retrieval?";
const sources=[{title:"MDN If-None-Match",url:"https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/If-None-Match",snippet:"The HTTP If-None-Match request header makes a request conditional. For GET and HEAD, the server sends the resource only when its ETag does not match. Otherwise it responds with 304 Not Modified."}];
let id:string|undefined;
const ctl=new AbortController();
try {
  await runDurableResearch(user,{query,tier:"lite",signal:ctl.signal,status:()=>{},initialSources:Promise.resolve(sources),onStage:stage=>{if(stage.node==="assess")ctl.abort(new Error("Controlled disconnect"));}},task=>{id=task;});
  throw new Error("Cancelled research did not stop");
} catch(error){if(!(error instanceof Error)||error.message!=="Controlled disconnect")throw error;}
if(!id)throw new Error("Task was not recorded");
const {data:saved}=await sb.from("aura_research_tasks").select("status,checkpoint").eq("id",id).single();
if(saved?.status!=="interrupted"||saved.checkpoint?.searches!==1||saved.checkpoint?.sources?.length!==1)throw new Error("Interrupted evidence or budget was not saved");
let resumed=false;
const result=await runDurableResearch(user,{query,tier:"lite",signal:AbortSignal.timeout(30000),status:()=>{},onStage:stage=>{if(stage.node==="retrieve")throw new Error("Repeated spent search");}},(task,reused)=>{if(task!==id)throw new Error("Different task resumed");resumed=reused;});
if(!resumed||result.searches!==1||result.outcome!=="assessed")throw new Error("Real saved-state assessment did not resume");
const {data:events}=await sb.from("aura_task_events").select("revision,event").eq("task_id",id).order("revision");
if(!events?.length||events.some((event,index)=>event.revision!==index+1))throw new Error("Task event history is inconsistent");
console.log("Real interrupted checkpoint, unchanged search budget, resumed provider assessment and sequential event readback: passed");
const {error:cleanupError}=await sb.from("aura_research_tasks").delete().eq("id",id).eq("user_id",session.user_id);
if(cleanupError)throw new Error("Controlled task cleanup failed");