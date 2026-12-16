import { createFileRoute } from "@tanstack/react-router";
import { readJson } from "@/lib/requestGuard.server";
import { getRequestUser, signInRequired } from "@/lib/requestAuth.server";

/**
 * Real AI video: POST { prompt } starts a job, GET ?provider=&id= polls it.
 * Ladder: Fal.ai Wan (FAL_KEY) → Luma (LUMA_API_KEY) → Replicate Hailuo (REPLICATE_API_TOKEN).
 * Without any key returns 503 VIDEO_NOT_CONFIGURED so the chat keeps its scene-reel fallback.
 */
const env = (k: string) => process.env[k]?.trim() || "";
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const FAL_MODEL = "fal-ai/wan/v2.2-a14b/text-to-video";

async function start(prompt: string): Promise<{ provider: string; id: string } | null> {
  const fal = env("FAL_KEY");
  if (fal) {
    const r = await fetch(`https://queue.fal.run/${FAL_MODEL}`, {
      method: "POST", headers: { Authorization: `Key ${fal}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
    });
    if (r.ok) { const d = (await r.json()) as { request_id?: string }; if (d.request_id) return { provider: "fal", id: d.request_id }; }
    else console.warn(`[aura] fal video ${r.status}`);
  }
  const luma = env("LUMA_API_KEY");
  if (luma) {
    const r = await fetch("https://api.lumalabs.ai/dream-machine/v1/generations", {
      method: "POST", headers: { Authorization: `Bearer ${luma}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, model: "ray-2", resolution: "720p", duration: "5s" }),
    });
    if (r.ok) { const d = (await r.json()) as { id?: string }; if (d.id) return { provider: "luma", id: d.id }; }
    else console.warn(`[aura] luma video ${r.status}`);
  }
  const rep = env("REPLICATE_API_TOKEN");
  if (rep) {
    const r = await fetch("https://api.replicate.com/v1/models/minimax/video-01/predictions", {
      method: "POST", headers: { Authorization: `Bearer ${rep}`, "Content-Type": "application/json" },
      body: JSON.stringify({ input: { prompt } }),
    });
    if (r.ok) { const d = (await r.json()) as { id?: string }; if (d.id) return { provider: "replicate", id: d.id }; }
    else console.warn(`[aura] replicate video ${r.status}`);
  }
  return null;
}

type Poll = { status: "pending" | "done" | "failed"; url?: string };
async function poll(provider: string, id: string): Promise<Poll> {
  if (!/^[\w-]{6,80}$/.test(id)) return { status: "failed" };
  if (provider === "fal") {
    const h = { Authorization: `Key ${env("FAL_KEY")}` };
    const base = `https://queue.fal.run/fal-ai/wan/requests/${id}`;
    const s = (await (await fetch(`${base}/status`, { headers: h })).json()) as { status?: string };
    if (s.status !== "COMPLETED") return { status: s.status === "FAILED" ? "failed" : "pending" };
    const d = (await (await fetch(base, { headers: h })).json()) as { video?: { url?: string } };
    return d.video?.url ? { status: "done", url: d.video.url } : { status: "failed" };
  }
  if (provider === "luma") {
    const d = (await (await fetch(`https://api.lumalabs.ai/dream-machine/v1/generations/${id}`, {
      headers: { Authorization: `Bearer ${env("LUMA_API_KEY")}` },
    })).json()) as { state?: string; assets?: { video?: string } };
    if (d.state === "completed" && d.assets?.video) return { status: "done", url: d.assets.video };
    return { status: d.state === "failed" ? "failed" : "pending" };
  }
  if (provider === "replicate") {
    const d = (await (await fetch(`https://api.replicate.com/v1/predictions/${id}`, {
      headers: { Authorization: `Bearer ${env("REPLICATE_API_TOKEN")}` },
    })).json()) as { status?: string; output?: string | string[] };
    const out = Array.isArray(d.output) ? d.output[0] : d.output;
    if (d.status === "succeeded" && out) return { status: "done", url: out };
    return { status: d.status === "failed" || d.status === "canceled" ? "failed" : "pending" };
  }
  return { status: "failed" };
}

export const Route = createFileRoute("/api/generate-video")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!(await getRequestUser(request))) return signInRequired();
        const { prompt } = (await readJson(request)) as { prompt?: string };
        if (!prompt?.trim()) return json({ error: "Missing prompt" }, 400);
        const paused = await (await import("@/lib/appSettings.server")).featurePaused("videos_enabled");
        if (paused) return json({ error: paused }, 503);
        if (!env("FAL_KEY") && !env("LUMA_API_KEY") && !env("REPLICATE_API_TOKEN")) return json({ error: "VIDEO_NOT_CONFIGURED" }, 503);
        const { consumeUsage } = await import("@/lib/usage.server");
        const usage = await consumeUsage(request, "video");
        if (!usage.ok) return json({ error: usage.error, limitReached: usage.status === 429 }, usage.status ?? 429);
        const job = await start(prompt.trim().slice(0, 1500));
        if (job) return json(job);
        // No provider accepted the job: a free user's daily video is given back.
        if (usage.userId && usage.plan === "free") await (await import("@/lib/usage.server")).releaseUsage(usage.userId, "video");
        return json({ error: "Video servers are busy. Try again soon." }, 503);
      },
      GET: async ({ request }) => {
        if (!(await getRequestUser(request))) return signInRequired();
        const u = new URL(request.url);
        try {
          return json(await poll(u.searchParams.get("provider") ?? "", u.searchParams.get("id") ?? ""));
        } catch {
          return json({ status: "pending" });
        }
      },
    },
  },
});
