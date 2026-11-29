import {describe,it,expect} from "vitest";
import {createClient} from "@supabase/supabase-js";
// Live access checks use a disposable test session supplied by the browser verification.
const token=process.env["WORKSPACE_TEST_TOKEN"];
const url=process.env["WORKSPACE_TEST_URL"];
const key=process.env["WORKSPACE_TEST_KEY"];
describe.skipIf(!token||!url||!key)("private workspace access",()=>{
  it("rejects inserting a project owned by another account",async()=>{
    if(!url||!key||!token)throw new Error("Test session missing");
    const client=createClient(url,key,{auth:{persistSession:false,storageKey:"workspace-owner-test"},global:{headers:{Authorization:`Bearer ${token}`}}});
    const r=await client.from("aura_projects").insert({user_id:"00000000-0000-0000-0000-000000000001",name:"Forbidden"}).select();
    expect(r.error?.code).toBe("42501");expect(r.data).toBeNull();
  });
  it("does not expose private projects to anonymous visitors",async()=>{
    if(!url||!key)throw new Error("Test configuration missing");
    const client=createClient(url,key,{auth:{persistSession:false,storageKey:"workspace-anon-test"}});
    const r=await client.from("aura_projects").select("id");
    expect([undefined,"42501"]).toContain(r.error?.code);expect(r.data ?? []).toEqual([]);
  });
});