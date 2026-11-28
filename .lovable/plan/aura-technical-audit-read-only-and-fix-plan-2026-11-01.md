# AURA technical audit (read-only) and fix plan

Nothing was changed. The findings come from reading the source code. Items marked RUNTIME still need a live check.

## 1. How the AI models are set up (confirmed)
- There are two separate routing systems:
  - `src/lib/auraFleet.server.ts` (L21-77) handles streamed chat. It is called through `src/lib/chatStream.server.ts:26`.
  - OmniRoute (`src/lib/omniroute/*`) handles non-streamed chat, voice and the stream fallback (`src/routes/api/jarvis-chat.ts` ~L285-305).
  - Two systems means two sets of failover rules, health tracking and alerts to keep in sync.
- Fleet providers are all third-party: Gemini, Groq, NVIDIA, Mistral/Codestral, GitHub Models (gpt-4o-mini), OpenRouter free models and Cloudflare Workers AI.
- Some task types have no real backup:
  - `code` uses only Gemini (L74).
  - `vision` uses only Gemini, then GitHub (L71).
  - If Gemini is down, coding fails completely.
- Some model IDs need checking: `qwen/qwen3.8-27b` (Groq), `gemini-3-flash-preview` and `google/gemma-4-31b-it:free`. RUNTIME: confirm these models exist. A wrong name would cause a 4xx error on every call to that provider.
- Desktop agent (`src/routes/api/desktop-agent.ts:41-44`) calls Gemini directly with `GEMINI_API_KEY`. It skips both routing systems and has no failover.

## 2. Own model or orchestration (confirmed)
- AURA mainly coordinates third-party models.
- The only in-house model is in `src/lib/auraGpuBrain.server.ts`: a fine-tuned Qwen2.5-3B on a free Colab T4, reached through a temporary trycloudflare tunnel. The default URL is hardcoded at L9.
- It is only used for paid Ultra and Flash users who are not writing in Telugu (`jarvis-chat.ts` ~L267-282).
- What it gets:
  - A one-line system prompt.
  - The last 8 messages.
  - No web search sources, no document context, no reasoning rules.
  - A 60s timeout.
- Result: paying users get a 3B model. It is likely weaker than the free Lite path, which uses Gemini/Groq 27B-70B models.
- When Colab sleeps, each request waits up to 60s before falling back.
- Streaming is faked: the whole reply is sent as one chunk.

## 3. Capabilities and limits
- **Reasoning:** the prompt asks the model for `<think>` blocks (jarvis-chat REASONING section). This is a prompt instruction, not a reasoning model. The shown "thought process" is text the model wrote, not checked working.
- **Verification:** `auraCognition.server.ts` has plan, checkCode and verify. RUNTIME: confirm verify actually re-checks answers and isn't just a prompt pass.
- **RAG (document lookup):** `rag.server.ts`. jarvis-chat L178-193 takes the top 6 chunks of up to 1500 characters each. RUNTIME: check whether retrieval is keyword-based or uses embeddings.
- **Memory:** chat history lives in the browser (localStorage, plus IndexedDB for images). History does not sync across devices unless saved separately.
- **Web search:** `websearch.server.ts` uses Google News RSS, Wikipedia and DuckDuckGo with a 1.5-1.8s timeout. This gives short snippets, not full page reads. It is not equal to "Perplexity Pro"-style research.
- **Vision:** Gemini, then GitHub gpt-4o-mini. "Live Vision" is a client feature on top of this.

## 4. Security and privacy (most important)
- **CRITICAL: AI endpoints with no sign-in and no limit.** These cost money on our keys and anyone on the internet can call them:
  - `/api/jarvis-chat` (free tier)
  - `/api/agent-operator`, `/api/desktop-agent`, `/api/agent-plan`
  - `/api/chat-title`, `/api/stt`, `/api/tts`, `/api/yt-first`
- **Only images and files are limited.** The 5/day limit (`usage.server.ts`) covers images and files, not chat, voice or the agents.
- **CRITICAL: no size limits.**
  - `request.json()` is used with no body size cap (jarvis-chat L151, desktop-agent L33).
  - Chat `history` has no message-count or length cap before it goes to providers.
  - Base64 screenshots and images have no size check.
- **HIGH: `/api/ai-health` is open to everyone.**
  - It shows the provider list, models, how many keys each provider has, which keys are unhealthy, and usage numbers.
  - `?probe=1` lets anyone make us ping every provider, which spends quota.
- **MEDIUM:** `/api/brain-status` is public and the tunnel URL is in the code. The tunnel has no auth header (`auraGpuBrain.server.ts` L30-34), so anyone who finds the URL can use the GPU.
- **Desktop control and prompt injection.**
  - The desktop operator acts on what it sees in screenshots and web pages.
  - Its safety rules (confirm before pay or delete, hand passwords and CAPTCHAs back to the user) exist only in the system prompt (`agent-operator.ts` SYSTEM).
  - RUNTIME: check the Electron side. Folder limits and confirm steps must be enforced in the client code, not just trusted from the model's reply.
- **MCP tool results go back to the model.** Text from external tools (`mcp.run.ts`, up to 8000 characters) can contain injected instructions. RUNTIME: confirm write actions really require the user to confirm on the server side.
- **Telegram token workaround:** `telegram.server.ts` patches the token in code (`replace("Glb_","GIb_")`). That is a code-level patch of a secret. The stored secret should be fixed instead.
- **Data isolation:** paid-plan checks use the user's own session token, so database security rules apply (good). MCP connections are scoped by userId (good). RUNTIME: run a security scan on the database rules for every table.
- **Error reporting:** `/api/public/error-report` accepts unauthenticated inserts. It only blocks repeats of the same message, so random messages could flood the error table and Telegram.

## 5. Reliability, speed and cost
- A paid request waits up to 60s when Colab is asleep (see §2).
- Two routing systems mean double the maintenance, and health and failover can disagree.
- Provider alert throttling is kept in memory per server instance. On Cloudflare Workers that memory resets often, so alerts may repeat or be missed.
- Free-tier providers (OpenRouter `:free`, GitHub Models, Groq) have tight daily caps. Open endpoints make running out of quota likely.
- There is no budget or cost tracking per user.

## 6. Claims that are not implemented or are misleading
- The "Deepak's GPU brain" path for paid plans is a 3B Colab model with very little context, presented as the premium tier.
- "Thinking", "Perplexity-level research" and "Claude-level artifacts" are prompt-driven approximations.
- The system prompt describes the Mobile App, Live Vision and Desktop Companion as features. RUNTIME: confirm each one ships before AURA states it as available.
- "Unlimited" paid plans have no fair-use cap on the server.
- Earlier ideas about ChatGPT-beating claims and benchmarks have nothing behind them in the code. There are no benchmarks.

## 7. Tests
- There are 21 test cases in total, across: auraFleet (3), auraCognition (6), auraBrain (4), teluguDetect (3), IntelligentUI (2), desktop build (2) and routing (1).
- Missing tests:
  - Sign-in and quota enforcement.
  - consume_usage limits.
  - Payment and subscription checks.
  - OmniRoute failover.
  - Request size limits.
  - Public endpoint exposure.
  - Answer-quality evals or benchmarks.

## Proposed fix order (for approval)
1. Require sign-in, or add a guest quota, on every AI endpoint in §4. Add a daily chat/voice/agent quota through `consume_usage`.
2. Add body-size and history caps: for example 1MB JSON, 40 messages, 32k characters, and an image size check.
3. Restrict `/api/ai-health` and `/api/brain-status` to admins. Remove `?probe` for the public.
4. Paid plans: send the request to the strongest cloud models first. Use the GPU brain only with a health check and a short timeout. Add a shared-secret header to the tunnel.
5. Merge the streamed fleet into OmniRoute so there is one failover path.
6. Fix the Telegram secret directly and remove the code patch. Rate-limit error-report by IP.
7. Add tests for items 1-3 and the paid-plan check.

## Technical notes
- Shared guard helper: `requireUserOrGuest(request)` returns the userId, or guest status checked against a device quota.
- Usage kinds to add: `chat`, `voice`, `agent`. Limit values need your decision before building.
