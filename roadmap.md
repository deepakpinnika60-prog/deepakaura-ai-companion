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
- [x] Correction: the published app's AI keys work (39 successful coding calls in 14 days). The 401 from the key vault was only this workspace's test environment, not the live app.
- [x] "Response interrupted" in My Apps (18:13 UTC): the planning call's connection dropped after its first words and both backup coding models answered 404 (retired). Fixed: same-model retry for coding, alias backups, plan asked again once, repair no longer re-plans, a working app is saved even when a check is missed.
- [x] Admin: App Builder tab (build results, coding engine record, failure reasons), engine record on AI Fleet, switches for App Builder / MAX / Web Operator / pictures / videos, editable coding engine list. Build history table aura_app_builds.
- [x] My Apps: more starter ideas by category, rename / copy / download per app, build timer, notice when a saved app missed a check.
- [ ] Not verified with a real build: no AI keys in this workspace, so no app was actually generated after the fix. Needs one real build on the published app after publishing; "gemini-flash-latest" as a backup name is unconfirmed until the App Builder tab shows it answering.
- [ ] Not seen in a browser: /apps and /admin need a signed-in (admin) session, which this workspace does not have.
- [ ] Builds started from a chat message are not in the build history (only My Apps).

## App builder quality (17 Dec)
- [x] AURA App Kit: every new build starts from a ready design system (light/dark, brand hue, layout, components, motion), window.kit helpers (views, dialogs, toasts, storage, icons, sound) and a 2D game engine (one loop, keyboard + touch + on-screen pad, particles, shake, tweens, high scores). Checked in a real browser with a sample app and a sample game on desktop and phone sizes.
- [x] Real photographs in built apps (data-photo / kit.photo) through /api/public/app-photo; gradient fallback, never a broken image. Checked with 8 live lookups.
- [x] Builder instructions rewritten around design quality, pictures and game feel; the old "no images, system fonts only" rule removed; Google Fonts allowed.
- [x] Automatic checks now see games running (check frame on screen, timer fallback in the engine); the real checker passed a kit app and a kit game and caught a broken one.
- [x] Documentation removed from the side menu (page still at /docs).
- [ ] Not verified with a real AI build: this workspace has no AI keys, so how well the coding model uses the kit is unknown until a build is run on the published app. Older saved apps are unchanged (they do not use the kit) and need "Update" or a rebuild to get the new look.
- [ ] Photo relevance drops for a higher data-n on the same subject (free sources rank by words, not looks); some free-licence photos expect a credit line that built apps do not show.

## Sky Cloud (18 Dec)
- [x] /skycloud workspace: start page with consent, live screen view with ink (pointer, box, arrow, underline, circle, stroke), text bubble, captions, activity list, typed instructions, Guide / Dry run / Drive, Ask first / Hands-free, Esc twice to stop, floating always-on-top bar with close-up (Chrome/Edge).
- [x] Same Live voice engine as AURA Live with Sky Cloud's own instructions and tools; Drive tool only for AURA Ultra; admin switch "Sky Cloud".
- [x] Safety gate (never types secrets, asks before send/delete/pay/install, stops repeats and bursts, needs entire screen for clicks); 21 tests plus session tests; full browser run with a simulated voice service and laptop app.
- [x] Links: side menu, desktop rail, chat bar icon (laptops).
- [ ] Not verified with the real voice service: this workspace has no AI keys. How accurately the model points, and how it behaves in Telugu, is unknown until a real session on the published app.
- [ ] Laptop app update (see-through ink over other apps, precise positions, drag, auramax.space allowed) is written but never run: needs the GitHub desktop build and a test on a Windows laptop. Until installed, Drive from auramax.space cannot reach an older laptop app.
- [ ] Floating bar not opened in the test browser (headless Chromium has no picture-in-picture window).
- [ ] Not possible on the web: phones cannot share a screen in a browser; Drive is Windows only; Esc works only while the AURA window or floating bar has focus.
