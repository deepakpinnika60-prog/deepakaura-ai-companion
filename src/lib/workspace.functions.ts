import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list") }),
  z.object({ action: z.literal("project"), id: z.string().uuid().optional(), name: z.string().trim().min(1).max(100), instructions: z.string().max(8000), memory: z.string().max(12000) }),
  z.object({ action: z.literal("deleteProject"), id: z.string().uuid() }),
  z.object({ action: z.literal("items"), id: z.string().uuid() }),
  z.object({ action: z.literal("file"), projectId: z.string().uuid(), name: z.string().max(200), content: z.string().min(1).max(180000) }),
  z.object({ action: z.literal("deleteItem"), id: z.string().uuid() }),
  z.object({ action: z.literal("linkChat"), projectId: z.string().uuid(), conversationId: z.string().uuid(), name: z.string().max(200) }),
  z.object({ action: z.literal("chat"), id: z.string().uuid() }),
  z.object({ action: z.literal("canvas"), id: z.string().uuid().optional(), projectId: z.string().uuid().nullable(), title: z.string().trim().min(1).max(200), content: z.string().max(180000) }),
  z.object({ action: z.literal("deleteCanvas"), id: z.string().uuid() }),
  z.object({ action: z.literal("versions"), id: z.string().uuid() }),
  z.object({ action: z.literal("quality"), key: z.string().max(160), tier: z.string().max(40), provider: z.string().max(100).nullable(), model: z.string().max(150).nullable(), firstMs: z.number().int().nonnegative().nullable(), durationMs: z.number().int().nonnegative(), outcome: z.enum(["success","failed","cancelled"]) }),
  z.object({ action: z.literal("rate"), key: z.string().max(160), rating: z.enum(["up","down"]), prompt: z.string().max(8000).optional(), answer: z.string().max(24000).optional(), provider: z.string().max(100).nullable().optional(), model: z.string().max(150).nullable().optional(), turn: z.string().max(400).optional() }),
  z.object({ action: z.literal("consent") }),
  z.object({ action: z.literal("setConsent"), granted: z.boolean() }),
]);

export const workspaceAction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof Input>) => Input.parse(input))
  .handler(async ({ data: d, context: { supabase: sb, userId } }) => {
    if (d.action === "list") {
      const [p,c,q] = await Promise.all([sb.from("aura_projects").select("*").order("created_at",{ascending:false}), sb.from("aura_canvases").select("*").order("updated_at",{ascending:false}).limit(100), sb.from("aura_answer_quality").select("*").order("created_at",{ascending:false}).limit(500)]);
      if (p.error || c.error || q.error) throw new Error("Couldn't load your workspace.");
      return { projects:p.data ?? [], canvases:c.data ?? [], quality:q.data ?? [] };
    }
    if (d.action === "items") {
      const {data,error} = await sb.from("aura_project_items").select("*").eq("project_id",d.id).order("created_at");
      if(error) throw error; return {items:data ?? []};
    }
    if (d.action === "versions") {
      const {data,error}=await sb.from("aura_canvas_versions").select("id,title,content,created_at").eq("canvas_id",d.id).order("created_at",{ascending:false});
      if(error) throw error; return {versions:data ?? []};
    }
    if(d.action === "chat") {
      const {data,error} = await sb.from("messages").select("role,content,created_at,image_url").eq("conversation_id",d.id).order("created_at");
      if(error) throw error; return {messages:data ?? []};
    }
    if(d.action === "project") {
      const values={user_id:userId,name:d.name,instructions:d.instructions,memory:d.memory};
      const r=d.id ? await sb.from("aura_projects").update(values).eq("id",d.id).select().single() : await sb.from("aura_projects").insert(values).select().single();
      if(r.error) throw r.error; return {project:r.data};
    }
    if(d.action === "file") { const r=await sb.from("aura_project_items").insert({user_id:userId,project_id:d.projectId,kind:"file",name:d.name,content:d.content}); if(r.error) throw r.error; }
    if(d.action === "linkChat") { const r=await sb.from("aura_project_items").upsert({user_id:userId,project_id:d.projectId,conversation_id:d.conversationId,kind:"chat",name:d.name},{onConflict:"project_id,conversation_id"}); if(r.error) throw r.error; }
    if(d.action === "canvas") {
      const values={user_id:userId,project_id:d.projectId,title:d.title,content:d.content,updated_at:new Date().toISOString()};
      const r=d.id ? await sb.from("aura_canvases").update(values).eq("id",d.id).select().single() : await sb.from("aura_canvases").insert(values).select().single();
      if(r.error) throw r.error; return {canvas:r.data};
    }
    if(d.action === "quality") { const r=await sb.from("aura_answer_quality").upsert({user_id:userId,message_key:d.key,tier:d.tier,provider:d.provider,model:d.model,first_token_ms:d.firstMs,duration_ms:d.durationMs,outcome:d.outcome},{onConflict:"user_id,message_key"}); if(r.error) throw r.error; }
    if(d.action === "rate") {
      const r=await sb.from("aura_answer_quality").upsert({user_id:userId,message_key:d.key,rating:d.rating},{onConflict:"user_id,message_key"}); if(r.error) throw r.error;
      // A rating is feedback only. The turn becomes a learning candidate only with the user's recorded
      // consent and a server-signed, non-private turn receipt (learningConsent.server).
      const { saveLearningCandidate } = await import("./learningConsent.server");
      const learning = await saveLearningCandidate({ userId, key: d.key, rating: d.rating, prompt: d.prompt, answer: d.answer, turn: d.turn, provider: d.provider, model: d.model });
      return { ok: true, learning };
    }
    if (d.action === "consent") {
      const { activeLearningConsent } = await import("./learningConsent.server");
      return { learningConsent: Boolean(await activeLearningConsent(userId)) };
    }
    if (d.action === "setConsent") {
      const { setLearningConsent } = await import("./learningConsent.server");
      return { learningConsent: await setLearningConsent(userId, d.granted) };
    }
    if(d.action === "deleteProject") { const r=await sb.from("aura_projects").delete().eq("id",d.id); if(r.error) throw r.error; }
    if(d.action === "deleteItem") { const r=await sb.from("aura_project_items").delete().eq("id",d.id); if(r.error) throw r.error; }
    if(d.action === "deleteCanvas") { const r=await sb.from("aura_canvases").delete().eq("id",d.id); if(r.error) throw r.error; }
    return {ok:true};
  });