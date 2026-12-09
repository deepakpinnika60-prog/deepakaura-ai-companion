// Local verification only. Credentials are read in memory and never logged or persisted by this script.
import {readFile,writeFile} from "node:fs/promises";
import {createClient} from "@supabase/supabase-js";
import {ensureVaultKeys} from "../src/lib/vault.server";
import {deepRetrieve,repairKnowledgeEmbeddings,EMBEDDING_VERSION} from "../src/lib/rag.server";
import type {Database} from "../src/integrations/supabase/types";
await ensureVaultKeys();
const session=JSON.parse(await readFile("/root/.cache/lovable-auth/session.json","utf8")) as {access_token:string;user_id:string};
const url=process.env["SUPABASE_URL"],key=process.env["SUPABASE_PUBLISHABLE_KEY"];
if(!url||!key||!session.access_token)throw new Error("Local test configuration missing");
const sb=createClient<Database>(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:`Bearer ${session.access_token}`},fetch:(input,init)=>{const headers=new Headers(init?.headers);headers.set("apikey",key);return fetch(input,{...init,headers})}}});
const {data:identity,error:authError}=await sb.auth.getUser(session.access_token);
if(authError||identity.user?.id!==session.user_id)throw new Error("Test session not verified");
if(process.argv.includes("--reset-existing")||process.argv.includes("--cleanup")) {
  const ids=JSON.parse(await readFile("/tmp/browser/aura-pending/knowledge-ids.json","utf8")) as string[];
  const result=process.argv.includes("--cleanup")?await sb.from("knowledge_chunks").delete().eq("user_id",session.user_id).in("id",ids):await sb.from("knowledge_chunks").update({embedding:null,embedding_version:null}).eq("user_id",session.user_id).in("id",ids);
  if(result.error)throw new Error("Test fixture update failed");
  console.log("Test fixture update: passed");process.exit(0);
}
const name=`aura-verification-${crypto.randomUUID()}`;
const chunks=[{content:"Invoice INV-8721 is due on 22 December 2026. Invoice INV-8722 is due on 29 December 2026.",embedding:null},
 {content:"సెలవు విధానం: సంవత్సరానికి 18 రోజులు చెల్లింపు సెలవులు లభిస్తాయి. ఈ సమాచారం ఈ పత్రం నుండి మాత్రమే.",embedding:null}];
const {error:ingestError}=await sb.rpc("replace_aura_knowledge",{p_name:name,p_chunks:chunks});
if(ingestError)throw new Error("Atomic ingestion failed");
const {data:owned,error:readError}=await sb.from("knowledge_chunks").select("id,content,embedding_version").eq("user_id",session.user_id).eq("source_name",name);
if(readError||owned?.length!==2)throw new Error("Inserted passages could not be read back");
const ids=owned.map(row=>row.id);
await writeFile("/tmp/browser/aura-pending/knowledge-ids.json",JSON.stringify(ids));
const {error:badWrite}=await sb.rpc("replace_aura_knowledge",{p_name:name,p_chunks:[{content:"must not replace",embedding:"[1,2]"}]});
if(!badWrite)throw new Error("Invalid vector was accepted");
const {data:after}=await sb.from("knowledge_chunks").select("id,content").in("id",ids);
if(after?.length!==2||after.some(row=>!chunks.some(chunk=>chunk.content===row.content)))throw new Error("Failed replacement lost original text");
console.log("atomic invalid-vector rollback: passed");
const repaired=await repairKnowledgeEmbeddings(sb,session.user_id,32);
if(repaired.updated<2)throw new Error("Embedding repair did not update passages");
const {data:versions}=await sb.from("knowledge_chunks").select("embedding_version").in("id",ids);
if(versions?.some(row=>row.embedding_version!==EMBEDDING_VERSION))throw new Error("Wrong embedding version");
console.log("real embedding repair and version readback: passed");
const result=await deepRetrieve(sb,session.user_id,"When is INV-8721 due?",4);
if(!result.some(row=>row.content.includes("22 December 2026")))throw new Error("Hybrid document retrieval failed");
console.log("real hybrid/neural document retrieval: passed");
const foreign=await deepRetrieve(sb,"00000000-0000-0000-0000-000000000000","When is INV-8721 due?",4);
if(foreign.length)throw new Error("Cross-owner document leak");
const {error:claimDenied}=await sb.rpc("claim_aura_research",{p_id:crypto.randomUUID(),p_user:session.user_id,p_token:crypto.randomUUID()});
if(!claimDenied)throw new Error("Client can forge task leases");
console.log("cross-owner isolation and server-only task writes: passed");