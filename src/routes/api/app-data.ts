import { createFileRoute } from "@tanstack/react-router";
import { appDataInput } from "@/lib/appData";
import { getRequestUser, signInRequired } from "@/lib/requestAuth.server";
import { readJson } from "@/lib/requestGuard.server";

export const Route = createFileRoute("/api/app-data")({
  server: { handlers: { POST: async ({ request }) => {
    const user = await getRequestUser(request);
    if (!user) return signInRequired();
    const parsed = appDataInput.safeParse(await readJson(request, 120000).catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid app data request." }, { status: 400 });
    const input = parsed.data;
    const { data: app, error: ownerError } = await user.sb.from("aura_canvases")
      .select("id").eq("id", input.appId).eq("user_id", user.userId).maybeSingle();
    if (ownerError) return Response.json({ error: "App ownership could not be checked." }, { status: 503 });
    if (!app) return Response.json({ error: "App not found." }, { status: 404 });
    const rows = () => user.sb.from("aura_app_data").select("key,value,updated_at")
      .eq("app_id", input.appId).eq("user_id", user.userId);
    if (input.action === "get") {
      const { data, error } = await rows().eq("key", input.key).maybeSingle();
      return error ? unavailable() : reply(data?.value ?? null);
    }
    if (input.action === "list") {
      let query = rows().order("key").limit(101);
      if (input.after) query = query.gt("key", input.after);
      const { data, error } = await query;
      if (error) return unavailable();
      const records = (data ?? []).slice(0, 100);
      return reply({ records, next: (data?.length ?? 0) > 100 ? records.at(-1)?.key ?? null : null });
    }
    if (input.action === "delete") {
      const { error } = await user.sb.from("aura_app_data").delete()
        .eq("app_id", input.appId).eq("user_id", user.userId).eq("key", input.key);
      return error ? unavailable() : reply(true);
    }
    const { error } = await user.sb.from("aura_app_data").upsert({
      app_id: input.appId, user_id: user.userId, key: input.key,
      value: input.value, updated_at: new Date().toISOString(),
    }, { onConflict: "app_id,key" });
    return error ? unavailable() : reply(true);
  } } },
});
const reply = (result: unknown) => Response.json({ result }, { headers: { "Cache-Control": "private, no-store" } });
const unavailable = () => Response.json({ error: "App data could not be saved or loaded. Try again." }, { status: 503 });