import { createFileRoute } from "@tanstack/react-router";
import { readJson, BODY_LIMITS } from "@/lib/requestGuard.server";

/**
 * Multi-tier image generation with fallbacks (no AI gateway).
 *
 * 1. Real people / places / landmarks → authentic Wikipedia photo
 *    (AI models fake celebrity faces badly).
 * 2. Keyed providers, each skipped when its key is missing or out of quota:
 *    OpenAI, Gemini image, Together (FLUX free), Cloudflare Workers AI.
 * 3. Keyless Pollinations with retries + backoff.
 * Response contract stays `{ image }` (data URL or https URL).
 */

const UA = "AURA-Assistant/1.0 (https://aura-si.lovable.app; contact@aura.si)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const bytesToDataUrl = (bytes: ArrayBuffer, mime: string): string => {
  const view = new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < view.length; i += 0x8000) {
    binary += String.fromCharCode(...view.subarray(i, i + 0x8000));
  }
  return `data:${mime};base64,${btoa(binary)}`;
};

const env = (k: string) => process.env[k]?.trim() || "";

/* ---------- Tier 1: real entities via Wikipedia ---------- */
const REAL =
  /\b(actor|actress|singer|politician|cricketer|footballer|player|athlete|film ?maker|director|businessman|businesswoman|entrepreneur|scientist|president|prime minister|chief minister|musician|composer|rapper|youtuber|monument|mausoleum|temple|fort|palace|tower|statue|city|capital|mountain|river|waterfall|stadium|bridge|landmark)\b/i;
const STYLE = /\b(cartoon|anime|drawing|painting|sketch|art|style|fantasy|futuristic|as a|in the|with|riding|wearing|logo|poster|3d|pixel|from|movie|film|look|design|wallpaper|avatar)\b/i;

/** Common Indian nicknames → exact Wikipedia titles. */
const ALIAS: Record<string, string> = {
  "sr ntr": "N._T._Rama_Rao", "ntr senior": "N._T._Rama_Rao", "senior ntr": "N._T._Rama_Rao",
  "jr ntr": "N._T._Rama_Rao_Jr.", "ntr": "N._T._Rama_Rao_Jr.", "tarak": "N._T._Rama_Rao_Jr.", "ntr jr": "N._T._Rama_Rao_Jr.",
  "chiru": "Chiranjeevi", "megastar": "Chiranjeevi", "balayya": "Nandamuri_Balakrishna", "balakrishna": "Nandamuri_Balakrishna",
  "pk": "Pawan_Kalyan", "pawan kalyan": "Pawan_Kalyan", "mahesh babu": "Mahesh_Babu", "allu arjun": "Allu_Arjun", "bunny": "Allu_Arjun",
  "ram charan": "Ram_Charan", "charan": "Ram_Charan", "prabhas": "Prabhas", "nani": "Nani_(actor)", "vijay devarakonda": "Vijay_Deverakonda",
  "rajinikanth": "Rajinikanth", "thalapathy vijay": "Vijay_(actor)", "srk": "Shah_Rukh_Khan", "virat kohli": "Virat_Kohli",
  "dhoni": "MS_Dhoni", "ms dhoni": "MS_Dhoni", "abdul kalam": "A._P._J._Abdul_Kalam", "apj abdul kalam": "A._P._J._Abdul_Kalam",
  "ambedkar": "B._R._Ambedkar", "gandhi": "Mahatma_Gandhi", "modi": "Narendra_Modi",
};

async function viaWikipedia(prompt: string): Promise<string | null> {
  const clean = prompt.trim().toLowerCase().replace(/^(a |an |the )?(photo|image|picture|pic) of /, "").replace(/[.!?]+$/, "");
  const words = clean.split(/\s+/);
  if (words.length > 5 || STYLE.test(clean)) return null;
  const tc = words.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
  const up = words.map((w, i) => (i > 0 && w.length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()));
  const variants = [ALIAS[clean], words.join("_"), tc.join("_"), up.join("_")].filter(Boolean) as string[];
  for (const variant of new Set(variants)) {
    try {
      const res = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(variant)}?redirect=true`,
        { headers: { "User-Agent": UA, Accept: "application/json" } },
      );
      if (!res.ok) continue;
      const d = (await res.json()) as {
        type?: string; description?: string;
        originalimage?: { source?: string }; thumbnail?: { source?: string };
      };
      if (d.type !== "standard" || !REAL.test(d.description ?? "")) continue;
      const src = d.originalimage?.source ?? d.thumbnail?.source;
      if (!src) continue;
      const img = await fetch(src, { headers: { "User-Agent": UA } });
      const mime = img.headers.get("Content-Type") ?? "";
      if (img.ok && mime.startsWith("image/")) return bytesToDataUrl(await img.arrayBuffer(), mime);
    } catch { /* try next variant */ }
  }
  return null;
}

/* ---------- Tier 2: keyed providers ---------- */
const imgLastAlert = new Map<string, number>();
async function alertImg(provider: string, status: number, body = "") {
  if (status && status < 429 && status !== 401 && status !== 403) return;
  const k = `${provider}:${status}`; const now = Date.now();
  if (now - (imgLastAlert.get(k) ?? 0) < 15 * 60_000) return;
  imgLastAlert.set(k, now);
  const why = status === 429 ? "Rate limit / quota over" : status === 401 || status === 403 ? "Invalid or expired API key" : status >= 500 ? "Provider server error" : "Request failed";
  const ist = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
  try {
    const { sendTelegram } = await import("@/lib/telegram.server");
    const { providerAlertText } = await import("@/lib/errorExplain");
    await sendTelegram(providerAlertText({ kind: "image", provider, status, when: ist, detail: `${why} ${body}` }));
  } catch { /* never break images */ }
}

async function viaOpenAI(prompt: string): Promise<string | null> {
  const key = env("OPENAI_API_KEY");
  if (!key) return null;
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-image-1", prompt, size: "1024x1024", n: 1 }),
  });
  if (!res.ok) { void alertImg("openai", res.status, await res.text().catch(() => "")); return null; }
  const data = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
  const first = data.data?.[0];
  if (first?.b64_json) return `data:image/png;base64,${first.b64_json}`;
  return first?.url ?? null;
}

async function viaGemini(prompt: string): Promise<string | null> {
  const key = env("GEMINI_API_KEY");
  if (!key) return null;
  for (const model of ["gemini-2.5-flash-image", "gemini-3.1-flash-image"]) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: `Generate an image: ${prompt}` }] }] }),
      },
    );
    if (!res.ok) { void alertImg(`gemini (${model})`, res.status, await res.text().catch(() => "")); continue; }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> } }>;
    };
    const part = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
    if (part?.inlineData?.data) return `data:${part.inlineData.mimeType ?? "image/png"};base64,${part.inlineData.data}`;
  }
  return null;
}

/** Image of the user, guided by their Reference photos (Gemini accepts image input). */
async function viaGeminiRefs(prompt: string, refs: string[]): Promise<string | null> {
  const key = env("GEMINI_API_KEY");
  if (!key || !refs.length) return null;
  const imageParts = refs
    .map((r) => /^data:(image\/[a-z+.-]+);base64,(.+)$/i.exec(r))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ inlineData: { mimeType: m[1], data: m[2] } }));
  if (!imageParts.length) return null;
  const text =
    `The photo(s) above show the user. Make the user the subject and keep their face, skin tone, hair and features clearly recognisable. Generate an image: ${prompt}`;
  for (const model of ["gemini-2.5-flash-image", "gemini-3.1-flash-image"]) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [...imageParts, { text }] }] }),
      },
    );
    if (!res.ok) { void alertImg(`gemini refs (${model})`, res.status, await res.text().catch(() => "")); continue; }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> } }>;
    };
    const part = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
    if (part?.inlineData?.data) return `data:${part.inlineData.mimeType ?? "image/png"};base64,${part.inlineData.data}`;
  }
  return null;
}

async function viaTogether(prompt: string): Promise<string | null> {
  const key = env("TOGETHER_API_KEY");
  if (!key) return null;
  const res = await fetch("https://api.together.xyz/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "black-forest-labs/FLUX.1-schnell-Free", prompt, width: 1024, height: 1024, steps: 4, n: 1,
      response_format: "b64_json",
    }),
  });
  if (!res.ok) { void alertImg("together", res.status, await res.text().catch(() => "")); return null; }
  const data = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
  const first = data.data?.[0];
  if (first?.b64_json) return `data:image/png;base64,${first.b64_json}`;
  return first?.url ?? null;
}

async function viaCloudflare(prompt: string): Promise<string | null> {
  const acct = env("CLOUDFLARE_ACCOUNT_ID");
  const token = env("CLOUDFLARE_API_TOKEN");
  if (!acct || !token) return null;
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${acct}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, steps: 8 }),
    },
  );
  if (!res.ok) { void alertImg("cloudflare", res.status, await res.text().catch(() => "")); return null; }
  const data = (await res.json()) as { result?: { image?: string } };
  return data.result?.image ? `data:image/jpeg;base64,${data.result.image}` : null;
}

/* FLUX.2 (much higher quality than FLUX.1 schnell) on the same free account; multipart input */
async function viaFlux2(prompt: string): Promise<string | null> {
  const acct = env("CLOUDFLARE_ACCOUNT_ID");
  const token = env("CLOUDFLARE_API_TOKEN");
  if (!acct || !token) return null;
  for (const model of ["flux-2-dev", "flux-2-klein-9b"]) {
    try {
      const fd = new FormData();
      fd.append("prompt", prompt);
      fd.append("width", "1024");
      fd.append("height", "1024");
      const res = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${acct}/ai/run/@cf/black-forest-labs/${model}`,
        { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: fd },
      );
      if (!res.ok) { void alertImg(`cloudflare ${model}`, res.status, await res.text().catch(() => "")); continue; }
      const data = (await res.json()) as { result?: { image?: string } };
      if (data.result?.image) return `data:image/jpeg;base64,${data.result.image}`;
    } catch { /* try next */ }
  }
  return null;
}

/* Fal.ai FLUX dev (sync endpoint) — FAL_KEY */
async function viaFal(prompt: string): Promise<string | null> {
  const key = env("FAL_KEY");
  if (!key) return null;
  const res = await fetch("https://fal.run/fal-ai/flux/dev", {
    method: "POST",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, image_size: "square_hd", num_images: 1, enable_safety_checker: true }),
  });
  if (!res.ok) { void alertImg("fal", res.status, await res.text().catch(() => "")); return null; }
  const data = (await res.json()) as { images?: Array<{ url?: string }> };
  return data.images?.[0]?.url ?? null;
}

/* Replicate FLUX 1.1 Pro (Prefer: wait) — REPLICATE_API_TOKEN */
async function viaReplicate(prompt: string): Promise<string | null> {
  const key = env("REPLICATE_API_TOKEN");
  if (!key) return null;
  const res = await fetch("https://api.replicate.com/v1/models/black-forest-labs/flux-1.1-pro/predictions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "wait=50" },
    body: JSON.stringify({ input: { prompt, aspect_ratio: "1:1", output_format: "jpg" } }),
  });
  if (!res.ok) { void alertImg("replicate", res.status, await res.text().catch(() => "")); return null; }
  const data = (await res.json()) as { output?: string | string[] };
  const out = Array.isArray(data.output) ? data.output[0] : data.output;
  if (!out) return null;
  // replicate.delivery links expire in ~1h, so inline the bytes
  const img = await fetch(out);
  const mime = img.headers.get("Content-Type") ?? "image/jpeg";
  return img.ok ? bytesToDataUrl(await img.arrayBuffer(), mime) : null;
}

/* ---------- Tier 3: keyless Pollinations with retry ---------- */
async function viaPollinations(prompt: string): Promise<string | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const seed = Math.floor(Math.random() * 1e6);
    const url =
      `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}` +
      `?width=768&height=768&seed=${seed}&nologo=true`;
    try {
      const res = await fetch(url, { headers: { Accept: "image/*" } });
      const mime = res.headers.get("Content-Type") ?? "";
      if (res.ok && mime.startsWith("image/")) {
        const buf = await res.arrayBuffer();
        if (buf.byteLength) return bytesToDataUrl(buf, mime);
      }
      if (res.status !== 429 && res.status < 500) return null;
      const ra = Number(res.headers.get("Retry-After"));
      await sleep(Math.min(ra > 0 ? ra * 1000 : 2000 * (attempt + 1), 8000) + Math.random() * 500);
    } catch {
      await sleep(1500 * (attempt + 1));
    }
  }
  return null;
}

/* ---------- Prompt designer: turns short/ambiguous asks into a precise visual brief ---------- */
const DESIGNER = `You are an expert image prompt designer (like ChatGPT's image prompt rewriter) for the FLUX model.
Rewrite the user's request into ONE detailed English visual prompt (max 90 words).
Rules:
- Identify people, actors, nicknames, movie titles, brands, places and cultural references correctly (Indian/Telugu cinema too: e.g. "ntr"/"jr ntr"/"tarak" = actor Jr NTR, a human man; "sr ntr" = legendary Telugu actor N. T. Rama Rao, a regal man in classic 1970s Telugu film look — never a sage or monk). Movie titles describe the film's look, never literal creatures or objects — "NTR from Dragon movie" is a human action hero, not a dragon.
- Indian man actors: South Indian man, brown skin, thick dark hair, trimmed beard and mustache unless the film says otherwise.
- Known film looks: Devara = coastal Red Sea village, rugged black shirt and lungi/dhoti, curly long hair, beard, stormy ocean at night, boat, blade weapon. Pushpa = red sandalwood smuggler, unkempt hair, thick beard, lifted shoulder, printed shirt, forest. RRR = 1920s Indian freedom fighter, Bheem in tribal attire / Ram in police uniform, fire and water. Baahubali = ancient Indian warrior king, armor, long hair, Mahishmati palace. Kalki 2898 AD = dystopian futuristic India, sci-fi armor. Salaar/KGF = dark gritty mass action, gold mines, smoke, black outfit. Dragon (NTR-Neel) = intense dark mass action, black outfit, smoke, fire.
- Never put Indian film heroes in leather biker jackets or turn them into creatures/old sages unless asked.
- Describe the subject explicitly: who/what it is, appearance, clothing, pose, expression.
- Match the requested format: poster, logo (flat vector, clean background, legible short text), anime, 3D render, wallpaper, sketch, photo, etc. Default to photorealistic cinematic.
- Add composition, lighting, color palette, background and quality cues.
- Translate Telugu/Tanglish/other languages into English.
- Output ONLY the prompt text, no quotes, no explanations.`;

async function chatOnce(url: string, key: string, model: string, raw: string): Promise<string | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, {
      method: "POST",
      signal: ctrl.signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: DESIGNER }, { role: "user", content: raw }],
        max_tokens: 1500,
        temperature: 0.4,
      }),
    });
    if (!res.ok) return null;
    const d = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const out = (d.choices?.[0]?.message?.content ?? "")
      .replace(/<think>[\s\S]*?<\/think>/gi, "")
      .replace(/^["'\s]+|["'\s]+$/g, "")
      .trim();
    return out.length > 15 ? out.slice(0, 1200) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function expandPrompt(raw: string): Promise<string | null> {
  const tries: Array<[string, string, string]> = [
    ["https://api.groq.com/openai/v1/chat/completions", env("GROQ_API_KEY"), "openai/gpt-oss-120b"],
    ["https://api.groq.com/openai/v1/chat/completions", env("GROQ_API_KEY"), "qwen/qwen3.8-27b"],
    ["https://api.groq.com/openai/v1/chat/completions", env("GROQ_API_KEY"), "openai/gpt-oss-20b"],
    ["https://api.mistral.ai/v1/chat/completions", env("MISTRAL_API_KEY"), "mistral-small-latest"],
    ["https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", env("GEMINI_API_KEY"), "gemini-flash-lite-latest"],
  ];
  for (const [url, key, model] of tries) {
    if (!key) continue;
    const out = await chatOnce(url, key, model, raw);
    if (out) return out;
  }
  return null;
}

export const Route = createFileRoute("/api/generate-image")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const json = (body: unknown, status = 200) =>
          new Response(JSON.stringify(body), {
            status,
            headers: { "Content-Type": "application/json" },
          });

        const { prompt, refs } = (await readJson(request, BODY_LIMITS.media)) as { prompt?: string; refs?: unknown };
        if (!prompt || !prompt.trim()) return json({ error: "Missing prompt" }, 400);
        const raw = prompt.trim();
        const refPhotos = Array.isArray(refs)
          ? refs.filter((r): r is string => typeof r === "string" && r.startsWith("data:image/") && r.length <= 2_000_000).slice(0, 3)
          : [];

        const paused = await (await import("@/lib/appSettings.server")).featurePaused("images_enabled");
        if (paused) return json({ error: paused }, 503);
        const { consumeUsage } = await import("@/lib/usage.server");
        const usage = await consumeUsage(request, "image");
        if (!usage.ok) return json({ error: usage.error, limitReached: usage.status === 429 }, usage.status ?? 429);

        if (refPhotos.length) {
          try {
            const mine = await viaGeminiRefs(raw, refPhotos);
            if (mine) return json({ image: mine, source: "gemini-refs" });
          } catch (e) {
            void alertImg("gemini refs", 0, String(e));
          }
        }

        if (!refPhotos.length) try {
          const real = await viaWikipedia(raw);
          if (real) return json({ image: real, source: "wikipedia" });
        } catch { /* fall through */ }

        const detailed =
          (await expandPrompt(raw)) ?? `A high quality, highly detailed, realistic image of ${raw}.`;
        const providers: Array<[string, (p: string) => Promise<string | null>]> = [
          ["fal", viaFal],
          ["replicate", viaReplicate],
          ["openai", viaOpenAI],
          ["flux2", viaFlux2],
          ["cloudflare", viaCloudflare],
          ["together", viaTogether],
          ["gemini", viaGemini],
          ["pollinations", viaPollinations],
        ];
        for (const [name, run] of providers) {
          try {
            const image = await run(detailed);
            if (image) return json({ image, source: name });
          } catch (e) {
            console.warn(`[aura] image provider ${name} errored`, e);
            void alertImg(name, 0, String(e));
          }
        }
        await alertImg("ALL", 503, raw.slice(0, 120));
        // Every provider failed: a free user's daily image is given back.
        if (usage.userId && usage.plan === "free") await (await import("@/lib/usage.server")).releaseUsage(usage.userId, "image");
        return json(
          { error: "Image servers are busy right now. Please try again in a minute." },
          503,
        );
      },
    },
  },
});
