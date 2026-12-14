# AURA read-only audit (HEAD 2090662) and fix plan

Scope inspected this turn: `src/routes/api/jarvis-chat.ts` (all 339 lines), `src/lib/auraController.ts`, `src/lib/auraController.weights.json` (metadata), `src/lib/auraChatDecision.server.ts`, `src/lib/auraReplyReview.server.ts`, `src/lib/auraBrain.ts` (`localAnswer`), `training/aura-controller/report.json`, usage sites of the controller (rg). No tests, builds or live calls were run.

Not inspected (C): UI chat client, `chatStream.server.ts` internals, `auraFleet.server.ts` beyond `classifyTask` location, `auraCognition.server.ts` `verify`, `chatAgent.server.ts`, `memoryEngine`/`memoryGraph`, migrations/RLS, `consume_usage` SQL, MAX/Operator/Live/Meetings/MCP routes, `train.py`/`curriculum.py` code, the other 12 review reports, the 176 test files' contents. Findings below are limited to that.

## A. Verified findings

1. The trained controller does not affect chat decisions. `controllerWithholdsTools` (auraController.ts:63) returns false because the weights set `negativeGateEnabled: false`; it is the only controller call on the chat path (auraChatDecision.server.ts:31). The controller only feeds language detection (`replyLanguage.ts:21`, `teluguDetect.ts:9`, `auraModel.ts:53`).
2. The published description of Controller V4 is wrong. The real labels are languages `english | tanglish | other` and intents `conversation | explain | research | build | identity`. There are no Telugu, Hindi, Code, Math, Coding or Self-harm labels. The "Language 100%" figure is the raw test score; regression language is 97.2% and selection is 97.2%. Intent is 82.5% on test and 72.2% on regression, and the report itself calls the test split "reused diagnostic, not fresh confirmation".
3. The controller abstains on most real Tenglish. It is "usable" only when at least half the words are in an 860-word vocabulary (auraController.ts:53-54). This matches the earlier "bhayya…bore kodutondi → Tamil" failure.
4. There is no crisis-safety path at runtime. Apart from the weights vocabulary, nothing in `src` matches `14416` or `Tele-MANAS`. Self-harm messages go through ordinary chat.
5. Tool choice is made by an extra sequential model call. `decideChatActions` runs up to 4 s through `fleetStream` (auraChatDecision.server.ts:32-41) before every signed-in grounded message. That adds latency and spends quota, and when it fails it falls back to "no research". This is what produced the "couldn't verify" or no-search answers on factual questions.
6. The verifier is not independent. `reviewAuraReply` calls `verify` through the same provider fleet and the same tier. The only deterministic check is `checkMathAnswer` on pure arithmetic (auraReplyReview.server.ts:24-27). Word problems such as the age puzzle or kinship questions get no real check.
7. Grounded research that returns no evidence is replaced by a refusal. `reviewEvidence && !evidence` → `unverifiedResearchReply` (line 35). This is the over-gating behind the Dhoni and challan refusals.
8. There are two prompt pipelines. The streaming path builds research inside `prepare` (jarvis-chat.ts:271-293); the non-streaming path builds it inline (220-232). Their conditions differ: for example, public-data lookup in non-stream mode skips the `needsPublicApi` check. Behaviour can differ depending on which client is calling.
9. Answers from `localAnswer` (time/date and similar) skip review and citation cleanup (jarvis-chat.ts:134-143). The file-output directive is still chosen by a keyword regex (line 164).
10. There is no token budget for added context. Up to 8 × 3600 chars of knowledge, 2000 chars of custom instructions, all memories, the digest and project files are added on top of a 32k-char history (lines 179-212) before `composeChatPrompt`. Memories and knowledge sent by the client are trusted as-is. That is fine for privacy, since they are the user's own, but it is a risk for cost and context overflow.
11. Signed-out guests are checked before the paid-plan check, and quota is charged before validation of `thinking` and `dataInput` (lines 117-129). A malformed request still uses up a Lite message.

## B. Plausible risks (need runtime checks)
- Worker CPU: the controller runs a dense 1024×64 loop in JS on every language detection, and `vocabulary.includes` does a linear scan over 860 words. Measure the CPU milliseconds per request.
- The 4 s decision call plus research (22 s) plus review may go past the Worker wall-time limit on long tasks.
- Language drift into Tamil or Hindi when the controller abstains: which fallback heuristic takes over is unverified.

## C. Missing evidence
- No end-to-end answer-quality benchmark exists. All accuracy figures are classifier metrics on developer-written synthetic data.
- The live check in `.lovable/reviews/aura-chat-ml-v4-live.json` stopped at a 429, so there is no live quality evidence.

## Wider audit additions (verified)
- `fleetStream` defaults to `tier: "ultra"` when the caller passes none (auraFleet.server.ts, `const tier = opts.tier ?? "ultra"`). `memory-extract.ts:48` and `app-ai.ts:40` show no tier in the call and may spend Ultra keys on Lite users (hypothesis until the spread args are checked).
- `/api/public/error-report` takes unauthenticated posts into `reportError`. If that forwards to Telegram it can be used to spam the alerts (hypothesis).
- No provider-weight fine-tuning or distillation exists anywhere in `src`. The only matches are model IDs in `omniroute/registry.ts`.
- Scheduled jobs check `authenticateCronRequest` (verified for max-tasks).

## P0
1. **Crisis safety path.** Add `src/lib/auraSafety.ts`, a deterministic multilingual risk classifier trained with the controller (new `crisis` intent in `curriculum.py`/`train.py`, recall-first threshold). Wire it before `localAnswer` in jarvis-chat.ts. It adds a verified helpline block and forces the empathetic route. Benefit: no unsafe miss. Risk: false positives. Metric: crisis recall ≥ 0.98 on a held-out set of 200 cases, false-positive rate < 3%.
2. **Answer-quality benchmark.** Add `src/lib/evals/auraChatBench.ts` and `benchmarks/chat-cases.jsonl` (≥500 cases: idioms, kinship, age and math word problems, refusal over-gating, language mirroring, repetition), with a grader of deterministic checks plus pairwise judging by a different provider. Run it in vitest with recorded fixtures and live with a flag. Metric: pass rate per category, tracked per commit.
3. **One pipeline.** Pull lines 145-297 of jarvis-chat.ts into `src/lib/auraChatPipeline.server.ts`, with a single `prepareContext()` used by both stream and non-stream paths. Metric: a parity test giving the same decision and context for both modes.

## P1
4. **Replace the 4 s LLM decision with the local controller.** Retrain with a `needs_fresh_facts` head, expand the vocabulary using subword/char features instead of the exact-word rule, and use the LLM decision only when the controller abstains. Metric: decision latency p50 < 5 ms, research recall on factual cases ≥ 0.95.
5. **Over-gating.** In auraReplyReview.server.ts, when research returns nothing, answer from model knowledge with a hedge instead of refusing. Metric: refusal rate on stable-fact cases < 5%.
6. **Independent verification.** The critic must use a different provider family from the drafter (auraFleet routing key). Add deterministic solvers in `src/lib/auraReasoning.ts` (linear age relations, kinship graph, unit and percentage arithmetic) that the reviewer compares against. Metric: logic category pass rate.
7. **Context budget.** Use `providerTokenBudget()` to rank and trim sections (knowledge, memory, digest) before `composeChatPrompt`. Metric: no request above the model context limit; p95 prompt tokens.

## P2
8. Fix the ordering: validate the input before `consume_usage`, and pass `localAnswer` output through the same cleanup step.
9. Measure controller CPU; precompute a vocabulary `Set` and flatten the weights into a `Float32Array`.
10. Correct the controller section of `training/aura-controller/README.md` and the project memory to the real labels and metrics.

All of this stays within TanStack Start and Workers: there are no GPU, Python or prompt-only patches. Training stays offline on CPU, and the exported weights are served in TypeScript.
