# AURA agentic foundations: verification and remaining scope

## Shipped in this request

- Request-local LangGraph (web entry point): retrieve → assess → at most one targeted retrieval → finalize. Reserve the two-query budget before parallel execution. Preserve deterministic source order, completed partial evidence, explicit coverage/gaps and cancellation. An assessment is not proof of factual truth.
- Reviews report approved/revised/unavailable. An unavailable required review cannot expose an unreviewed draft as complete. Deterministic failures cannot be overruled by a model saying VERIFIED.
- Shared completion rules across Fleet panel, non-streaming routing, Operator planner/composer/coder/vision: missing terminal states fail, refusals cannot be bypassed, exhausted output limits cannot be called successful.
- Whole-call deadlines and cancellation for chat/review/research/Operator calls. Health fanout capped at four, checks individually bounded even if an adapter ignores cancellation, empty or failed checks never pass, persistence failures never masquerade as recorded scans.
- Live health tries actual sockets on all configured permitted credentials, not only the first token that mints. Invalid setup stops; quotas remain reported, with no ephemeral tokens stored.
- GPU hosting explicitly excluded by the owner. Removed stale tunnel inference and status probes; compatibility status endpoint reports cloud mode without asserting untested online status.
- MAX requires every step plus nonempty result before completion. Partial reports/files remain available on failed tasks; no finished historical tasks are rewritten. Explicit no-web instructions cannot be overruled by a planner, and standalone writing/explanation uses a writer/reviewer plan with no fabricated web citations.
- Explicit no-picture requests now exclude search thumbnails as well as Wikipedia/concept pictures. Real research verification caught this sibling-path bug.

## Rule and paths checked

Rule: incomplete work must not appear successful; unavailable checking is not verification, and excluded web/media tools must stay excluded.

| Path | Evidence and disposition |
|---|---|
| Typed chat, sources, picture planning and fallback | Read chatStream, chatAgent, jarvis-chat, request policy; controlled regressions and actual signed-in UI completed. |
| Non-streaming/voice chat and utility completion | Read OmniRoute router/formats and jarvis-chat; shared completion/cancellation rules added; route contract tests passed. No physical voice certification. |
| Chat titles, public data lookup, plugin planner/summary | Read their callers; shared router now rejects incomplete/refused output before use. Raw tool results remain the summary fallback. Plugin account actions were not exercised or modified. |
| Web Operator planner/composer/coder/vision and scheduled routine | Read operatorBrain and operatorRoutine; shared terminal guardrails and execution budgets added; controlled regressions passed. Cloud browser interactions were not exercised. |
| Scheduled watch extraction | Read operator-watches; shared router guards completion before extraction. Existing alert records untouched; watches not run live. |
| MAX open page, authenticated API, scheduled driver, engine | Read max page/API/cron/engine/core; engine guard is shared by all drivers; actual task/write/review/reload checked. No arbitrary production tasks advanced. |
| Document retrieval and memory | Read rag deepRetrieve and MAX taskContext; exact/dense fusion and explicit owner filters retained. Not claimed neural reranking or re-certified live document quality. |
| Health/admin scan and scheduled scan | Read bugScan, cron route, admin functions, errorReport, generated cron auth; ran actual authorized cron route and read stored results. Live remained failing. |
| Bug database function | Read record_bug_issue migration: service-only atomic existing-row grouping retained, no permission or historical-record changes. New-fingerprint insert race not stress-tested. |
| GPU status/admin/profile and chat | Read each caller; removed inference/tunnel dependency and GPU presentation. Cloud status checked in real browser. |
| Content-route metadata | Inspected all ten leaf content routes: app-specific titles/descriptions and OG/Twitter metadata retained. |

## Verification

- Final full suite: **657 passed, 2 existing workspace-access tests skipped**, 93 passed files and one skipped file. Skips are not verified.
- Actual authenticated composer: research HTTP 200/done in 9,116ms, one search, real retrieve/assess/finalize events; English explanation 3,879ms; Tenglish encouragement 3,076ms. Saved conversation restored from sidebar after reload. No unwanted pictures, page errors or 390×844 overflow. These are single-request totals, not latency guarantees or a frontier-quality benchmark.
- Actual authorized scheduled scan route: HTTP 200 in 10,893ms; all 12 results persisted. **11 pass, Live fails**: primary, fallback and Lite credentials all reported socket quota. No user trial charges or payment changes.
- Actual MAX task after no-research fix: writer and reviewer both done, final result stored/read back through the page after reload; 86,761ms observation total. No researcher step, source links or invented research. Background-driver polling and post-result work contribute to duration; low-latency MAX is not certified.
- Latest harness build log: build OK. git diff check passed. The app-generated main.tsx useEffect diagnostic has no matching source file in this TanStack repository; no fabricated main.tsx was created.

## Not completed / release gates

This is a verified foundation and bounded agentic research upgrade, not all of AURA 2.0. Universal durable task state, shared permission-scoped specialist lifecycle, skill versioning/rollback and resumable general research remain unfinished engineering work (not a missing user permission). GPU training/serving is excluded, not pending.

Live's all-key quota prevents a real Live conversation; physical mic/camera/noise/network tests, Meetings mixed-language captions, broad dedicated-coder app/game certification and independent reviewed multilingual quality benchmarks remain unverified. No claim of better-than-frontier intelligence, zero bugs, zero hallucinations or percentage cost savings.

Publishing and one successful published scheduled scan are needed before resolving the historical cron-500 detector issue. Its root cause was not captured in the old report, so a local successful scan is not proof the past published error is permanently fixed. The Live quota issue stays open.