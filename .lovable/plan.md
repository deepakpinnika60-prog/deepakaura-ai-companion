# AURA chat audit — path to ChatGPT-class reliability (read-only)

Audited commit: `36d59c93aba50408c991b5b5b7030a0f36c1530a`
Files inventoried: 466 tracked (358 under `src/`, 49 test files). Files read line-by-line for the typed-chat path: 9 (`src/routes/api/jarvis-chat.ts`, `src/lib/chatStream.server.ts`, `src/lib/auraFleet.server.ts`, `src/lib/memoryEngine.ts`, `src/lib/requestGuard.server.ts`, `src/lib/chatAgent.server.ts`, `src/lib/chatIntent.ts`, relevant parts of `src/routes/index.tsx`, `src/lib/omniroute/formats.server.ts`). The other files were inventoried and searched, not fully read. MAX was left out, as you asked.

## 1. Verdict

What already works (confirmed in code):
- Server-side access checks before any paid call: guest allowance, Ultra subscription check, Lite daily allowance (jarvis-chat.ts 103–141).
- A multi-provider ladder per task, with cooldowns that follow Retry-After headers and Telegram alerts (auraFleet.server.ts 86–95, 157–265).
- Hidden reasoning is filtered out mid-stream; NDJSON events cover status, sources, deltas, follow-ups and errors (chatStream.server.ts).
- Web research, a public-data REST path, your own documents (RAG), project context, memory recall, a summary of older history, Python data analysis on E2B, a code/maths check-and-review pass, and concept pictures.
- Stop/abort is wired from the browser to the server; empty replies are dropped.

Biggest blockers (confirmed):
1. Most informative questions don't stream. `classifyTask` labels "explain / what is / how does / compare / latest" as `reasoning` (auraFleet 121–124), and chatStream 93–110 collects the whole draft before sending anything. ChatGPT shows text within about 1 second; AURA shows nothing until the full answer is done.
2. Long answers get cut off with no warning. `fleetStream` never reads `finish_reason`/`length` (auraFleet 236–246), so answers that hit 4096 tokens just stop. Only the OmniRoute fallback continues truncated answers.
3. A failure mid-answer throws the partial text away (auraFleet 255) instead of resuming on the next provider.
4. Routing is decided by regex. The keyword lists in intentOf/FOLLOW_UP decide the model, buffering, search and pictures. One wrong match changes all four.
5. Ultra voice / non-stream replies go to a 3B Colab model (jarvis-chat 266–282). Paying users get the weakest model whenever that endpoint is online.
6. One 3,576-line page (`src/routes/index.tsx`) holds 6 separate `fetch("/api/jarvis-chat")` call sites (932, 1319, 1455, 1483, 1519, 1699) and one stream parser. Behaviour drifts between paths.

## 2. Prioritized improvements

### P0
**P0-1 Stream reasoning answers** — chatStream.server.ts 93–110; auraFleet 119–130.
- Now: code, reasoning and thinking answers are drafted silently and verified, then sent in one go.
- Change: buffer only when `task === "code"` or `needsAnswerReview(...)` is true. Plain reasoning streams through `createScrubber` like general answers. For reviewed answers, send `status` events and keep the "Checking…" UI.
- Risk: a maths answer that fails checkMath has already been shown. Handle it by appending a correction block rather than blocking.
- Tests: `chatStream.test.ts` — an "explain X" prompt sends its first delta before the stream ends; a proof prompt still goes through verify.

**P0-2 Continue truncated answers** — auraFleet 236–249.
- Now: `finish_reason` is ignored.
- Change: record `choices[0].finish_reason`. On `length`, make up to 2 continuation calls on the same provider (assistant prefix plus "continue exactly where you stopped") and yield the deltas.
- Tests: a mocked provider returns `length` and then `stop`, and the output joins both parts.

**P0-3 Resume after a mid-stream failure** — auraFleet 251–255.
- Now: throws "Response interrupted".
- Change: keep the emitted text. On error, move to the next provider with the partial answer as an assistant prefix plus a continue instruction, and mark it in the `meta` event.
- Tests: provider A dies after 3 deltas and provider B finishes; the user sees one continuous answer.

**P0-4 Remove the 3B model from paid replies** — jarvis-chat 266–282.
- Change: gate `auraGpuBrainChat` behind an explicit admin/experimental flag. By default, Ultra non-stream goes through `fleetStream`/`routeChatCompletion` with the `ultra` tier.
- Risk: any Colab experiment you care about loses traffic.
- Tests: an Ultra non-stream request never calls auraGpuBrain unless the flag is set.

**P0-5 One client chat transport** — src/routes/index.tsx 932, 1319–1440, 1455, 1483, 1519, 1699.
- Change: move to `src/lib/chatClient.ts` with `sendChat({mode: "typed" | "voice" | "vision" | "screen", ...})`. It owns headers, the abort controller, the NDJSON parser, the terminal-event check and error mapping. All 6 call sites use it. No change to the API or UI.
- Tests: a unit test of the parser covering split lines, a missing `done` (raises interrupted), and an `error` event.

### P1
**P1-1 Model-assisted routing with regex as backup** — auraFleet 119–155; chatAgent.server.ts 8–12.
- Change: one cheap classifier call (Groq/Gemini flash-lite, about 60 output tokens, 1.5 s timeout) returns `{task, needsSearch, needsPictures, needsArtifact, depth}`. If it times out, use the current regex. Cache by message hash within the request only.
- Tests: a table of 40 English/Telugu/Tanglish prompts that today go to the wrong place.

**P1-2 Real history summary** — memoryEngine.ts 54–67.
- Now: older turns are cut to 300 characters (user) and 120 characters (AURA) and joined together. Assistant decisions are mostly lost after 16 messages.
- Change: write a model summary of older turns, stored with the conversation and updated every N turns. Fall back to the current digest.
- Tests: a requirement set in turn 2 is still in the prompt at turn 30.

**P1-3 Regenerate and edit-then-resend**
- Confirmed missing: no `regenerat` or message-edit handler in index.tsx.
- Change: rebuild the request from `messages` up to that turn, using the existing transport and persistence (`persistTurn`), and keep sibling versions.
- Tests: regenerate replaces the last assistant turn and keeps the earlier turns.

**P1-4 Per-turn observability on the server**
- Now: only the client `saveQuality` (index.tsx 1262) records provider/firstMs. It is skipped for guests and incognito, and the server records no outcomes.
- Change: in `fleetStream`, record `{task, provider, model, attempts, ttft, total, finish_reason, error}` to a log table through supabaseAdmin. Store no message text.
- Tests: one row per request; no content columns.

**P1-5 Split prompts**
- jarvis-chat 12–53 and 166–170 always send FILES_PROMPT (about 3 KB) plus the UI schemas plus CANVAS rules, and chatStream 90 adds more system messages. That is 6+ system messages with conflicting priorities.
- Change: add the FILES and UI sections only when the classifier (P1-1) flags them, and merge everything into one system message through `composeChatPrompt`.
- Tests: a greeting prompt is under N characters; a file request includes FILES.

### P2
- P2-1: the streaming path skips `publicApiGrounding` when the request isn't streamed and vice versa (233 vs 319). Use one function for both.
- P2-2: images earlier in the history are dropped from text-only tasks (auraFleet 182). Add short alt-text captions for them instead.
- P2-3: the hardcoded `ADMIN_EMAILS` (requestGuard.server.ts 32) should use the `user_roles` table.
- P2-4: split `index.tsx` into composer, message list and stream hooks, after P0-5.

## 3. Genuinely missing
- Regenerate / edit-and-resend / branching (confirmed absent).
- Continuing truncated answers in the main streaming path (confirmed absent).
- Server-side records of each turn's outcome (confirmed absent).
- Model-written history summaries (the current digest is truncation only).

## 4. Upgrade, don't duplicate
- `fleetStream`: add continuation and resume. Keep the provider list.
- `classifyTask` / `researchNeeded`: keep as the fallback under the classifier.
- `compressHistory`: keep as the fallback under the summary.
- `streamChatResponse`: change the buffering rule only.
- OmniRoute: keep as the final fallback.

## 5. Order and acceptance
1. M1 Speed (P0-1, P0-2, P0-3): first visible text in under 1.5 s for 90% of explain-type prompts; no silently truncated answers in 20 long-answer prompts.
2. M2 Consistency (P0-4, P0-5): one transport; Ultra never reaches the 3B model; all existing tests pass.
3. M3 Judgment (P1-1, P1-5): the 40-prompt routing table reaches at least 95% correct.
4. M4 Continuity (P1-2, P1-3, P1-4): the turn-30 recall test passes; regenerate works; a log row exists per turn.
5. M5 P2 cleanup.

## 6. First 10 code changes
1. chatStream.server.ts 93: narrow the buffering condition to code or review-needed answers.
2. auraFleet 237: read `finish_reason`.
3. auraFleet: a continuation loop on `length` (max 2).
4. auraFleet 251–255: resume on the next provider with the partial answer as prefix.
5. jarvis-chat 269: gate auraGpuBrain behind a flag.
6. New `src/lib/chatClient.ts` holding the NDJSON parser and transport.
7. Move index.tsx 1319–1440 onto chatClient.
8. Move the other 5 call sites onto chatClient.
9. A `fleetStream` metrics hook plus a log table (migration).
10. A routing-table test file (40 multilingual prompts) to measure P1-1 against.

## Confirmed vs. not verified
- Confirmed by reading code: everything above with line numbers.
- Not verified: live time-to-first-text figures per task, how often truncation actually happens, the RAG retrieval quality inside `rag.server.ts`, and the behaviour of the Live voice path. These need runtime measurement (milestone M4 logging gives you that).
