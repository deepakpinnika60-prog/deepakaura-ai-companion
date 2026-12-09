# AURA ML foundations and Bug Detector verification

## Implemented
- Corpus-relative BM25 with Unicode combining marks, rank fusion with per-channel deduplication, canonical URL deduplication and relevance-first diversity. Government/education domains only break equal lexical-score ties; they do not override relevance.
- Gemini document/query embedding task types, shortened-vector unit normalization, dimensionality/finite/norm checks, response-count validation and request timeout. Existing untyped stored vectors are not silently rewritten; a reviewed reindex remains needed for consistent old/new retrieval quality.
- Every research batch reaches coverage assessment, including deep research and targeted follow-ups, under the existing two-search/deadline budget. Assessment is not factual certification.
- Protected-role administration with preserved verified-owner access; no temporary email allowlist or client-editable privileges.
- Credential redaction before diagnostic storage/alerts, email redaction before model diagnosis, complete typed diagnosis and conditional evidence-version saves.
- Health coverage and stale/missing checks, sampled success percentages, P95 latency, median/MAD baseline and sustained three-sample degradation/recovery. No fabricated uptime or calibrated confidence.
- Meetings audio-only capture uses existing authenticated multilingual STT, continuous recording and ordered bounded transcription. Silence sends no audio; final recording drains before notes; cancellation suppresses late results. Cloud hydration preserves current recordings/deletions; pause waits for its cloud write.
- Live/fallback sentence-pause contract unified at 700 ms, rather than retaining contradictory 500 ms fallback behaviour.

## Research basis and boundaries
- Retrieval optimization and evaluation: https://docs.langchain.com/oss/python/langchain/retrieval-optimization and https://docs.langchain.com/langsmith/evaluation-concepts
- Hosted embedding task types and shortened vectors: https://ai.google.dev/gemini-api/docs/embeddings
- Neural networks, attention, model weights, RL training, neural MoE, KV compression, speculative decoding and provider batching belong inside the hosted model service. Application routing is not any of those algorithms. No GPU hosting/training was introduced.
- BM25/RRF/diversity are implemented algorithms, not a newly trained cross-encoder. Statistical health anomalies are robust baseline comparisons, not a trained anomaly detector. No frontier-parity, zero-error or cost-saving guarantees.

## Observed verification
- Final suite: 699 passed, 2 existing skipped, 100 files (99 passed, one skipped). Latest harness entry: build OK. All ten content routes retain app-specific metadata; no generated assets.
- Real authenticated three-turn chat: research 9,337 ms; English explanation 4,449 ms; Tenglish composition 3,173 ms; HTTP 200/done, evidence-assessment stages, saved sidebar readback, mobile no overflow, no page errors. These are single observations, not benchmarks; semantic frontier quality is not certified.
- Real admin test-user flow: delegated protected role, health history, controlled synthetic issue diagnosis, reload, mark-fixed/readback, 390px layout; no page errors. Temporary role/issue removed. User's own account was unavailable to the sign-in helper, so checks used a test account, not the owner.
- Real scheduled-scan endpoint: HTTP 200, 10,052 ms, 12 completed checks; only Live failed. Database issue occurrence/readback confirmed. Historical published cron-500 issue remains open until published schedule verification.
- Real Meetings microphone fixture: public Whisper JFK recording, actual Groq STT HTTP 200, first segment observed 3,525 ms; Pause cloud write HTTP 201, reload/UI readback and mobile no overflow. Local reload plus write response were verified, but direct database-query tools did not consistently read the same test rows; cross-tool backend readback is not certified. Physical mic, Telugu accents/noise and complete meeting-note generation are not certified.
- Test account cleanup removed only explicit temporary role, issue and meeting IDs created by these checks.

## Unfinished work
- Live provider quota: all current credentials fail actual setup; cannot repair quota in app code. Physical camera/mic/network verification and publishing remain gates.
- Independent multilingual held-out grading, recorded Telugu/Tenglish acoustic benchmark and old document reindex are not complete.
- Full prompt-built app/game certification and dedicated-coder live-provider recovery were not reverified this turn.
- Universal durable task state, specialist permission/runtime, skill versioning/rollback, provenance memory, resumable research and shared event contract remain engineering work, not a credential or permission blocker. This request delivered measured foundational improvements, not the entire AURA 2.0 runtime.