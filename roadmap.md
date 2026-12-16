# Current completion tasks
- [x] V5 frozen artifact integrity, 520-row parity/isolation/metrics verified; two isolated runs matched each other, not released weights. Weights preserved.
- [x] Chat validation, crisis-before-quota, project/data access ordering, shared context bounds, stream cancellation and mocked JSON/NDJSON parity fixed and tested.
- [x] 590 answer cases audited; impossible ages, empty answers, citation boundaries and grading classifications fixed; offline runner tested. Fixtures are not answer-quality evidence.
- [x] Learning export re-redaction and preference held-out separation tested; speech validation/timeouts/redirect privacy tested.
- [x] Live Cloud RLS/policies and publication metadata inspected read-only; published site HTTP 200. No publish/deploy/schema/data changes.
- [x] Final 1041 regression tests, 8 Python tests, scoped non-formatting lint, production build and localhost safety smoke passed; consolidated report saved.
- [ ] Released V5 byte-identical reproduction: environment/numerical mismatch unresolved; no candidate promotion.
- [ ] Real provider/semantic quality, physical voice/network and two-user RLS tests: blocked by no-paid-call constraint, reviewers/device access and test session.
- [x] Server-verifiable learning consent/private-turn provenance and server-owned retrieval context.
- [x] (speech/helper ceilings added; chat still counts attempts) Uniform speech/utility usage policy and broad production/API security certification: existing behavior has no uniform daily enforcement; policy not invented.
- [ ] Full repository lint: failed (14242 errors/70 warnings in captured run), mostly formatting; unrelated mass rewrite intentionally avoided.
- [x] chiinu-8 gap closure: fail-closed quotas, speech/helper ceilings, hashed attempt-limited sign-in codes (5/hour cap), server-recorded learning consent + private-turn receipts, server-fetched memory/library, table/function privilege hardening; 1064 tests pass.
- [ ] Real served-answer sample: 10 of 20 served (guest daily allowance stopped it; no signed-in test session). Needs owner review of recorded answers; one invented-fact failure found (hallucination-resistance-1).
- [ ] Unverified: signed-in screens (consent switch, rating), two-account isolation test, Android build/device, V5 byte-identical reproduction, full lint.
- [x] Response intelligence (Deepak.txt): one Neuron identity and response principles in CHAT_CORE, conversation-aware reply language, calculation-check false alarms fixed, JSON/stream parity (plan task, shield, scrub), voice language conflict removed, benchmark grown to 650 cases with multi-turn categories.
- [ ] Real answer quality beyond a 10-question guest sample (false-premise 5/5 after vs 4/5 before, n too small): needs a signed-in test session and human review of Telugu/Tanglish naturalness, reasoning, coding and research answers.
- [x] Final response intelligence: stray foreign-script words removed on streaming and JSON replies (scriptDrift, conversation-aware allowance), fallback wording follows conversation language, benchmark 662 cases with a script-purity category; 1142 tests pass.
- [ ] Real-provider check of script purity and Telugu/Tanglish naturalness: guest daily allowance returned 429 on 2026-12-16; needs a signed-in test session or tomorrow's allowance, plus human review.
- [x] Script guard no longer loses the opening of a reply written wholly in another script (opening hold + flush), tested split and unsplit.
- [x] Signed-out isolation check against the live backend (2026-12-16): 45 of 45 tables return no rows to an anonymous caller (33 empty, 12 refused). Two signed-in accounts against each other still untested: needs two test accounts.

## App builder (16 Dec)
- [ ] BLOCKED on owner: the key vault refuses AURA's access token (401), so no AI keys load and nothing can be built or answered. Needs a valid AURA_VAULT_TOKEN (or the keys added as project secrets).
- [ ] After keys work: build 3 real apps/games from one prompt each and check size, animation and that the workflow tests pass. Not yet verified with a real build.
