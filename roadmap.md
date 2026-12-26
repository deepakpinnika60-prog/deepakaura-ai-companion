# Current completion tasks
## Restore normal account entry before source transfer (26 Dec)
- [x] Remove temporary password middleware, root gate, lock control and secret-dependent helpers; retain /access as a permanent redirect to normal entry. Restore AURA login/sign-up and MAX account entry without rolling back MAX features or changing Cloud data/provider settings.
- [x] Chromium verified normal AURA sign-in/sign-up, controlled account/signup failure, legacy /access redirect, signed-out MAX account entry and API 401, signed-in fixture five-tab/voice/approval flows at 1280×1800, 890×582 and 390×844, and AURA isolation. Full regression: 1708 passed / 5 skipped; platform build OK. No real account/provider sign-in or delivery claimed.
- [ ] New-account live sign-in and saved data require that destination’s own active Cloud, account/provider configuration and secrets; copying code does not transfer these.
## MAX hard failure and concurrency verification (25 Dec, latest request)
- [x] Approval value identity preserves edits/decisions through parent refreshes; synchronous send lock, failure-closed history/retry, stale task/history cancellation, explicit uncertain outcomes and batch-stop rules. Gmail task-card sends reserve the same owner/task/address history as fallback mail; unknown results retain their guard. No real mail sent.
- [x] Shared actual-instant schedule ordering across Feed, Upcoming and overview; timezone offsets, invalid dates, ties, 350-generation ancestry/cycles and multilingual/corrupt records tested. Rapid tab navigation no longer closes newly opened MAX voice through a delayed effect; explicit navigation closes it.
- [x] Full regression 1712 passed / 5 skipped across 167 passing files; final changed-area 98 passed. Repeatable browser check retained in src/test/auraMaxWorkspace.browser.py. Actual password-gated Chromium 1280×1800, 890×582, 390×844: five tabs, unsigned voice/reminder/API refusal, controlled email history failure/retry/uncertain result, one edited send/no fallback, phone card and AURA isolation passed. Platform build OK; no live account/provider evidence implied.
- [ ] Real account/provider delivery, Cloud persistence and permanent computer/mailbox/vault still require available services; do not provision paid services or bypass accounts.
## MAX non-Cloud gap closure (25 Dec, latest request)
- [x] Employee preferences use owner-private existing workspace records, explicit save, retained failed drafts, bounded validated settings and account/load guards. No new table or device storage.
- [x] MAX working rules load independently of fact ranking for every engine step; bounded owner-only reads fail closed before model calls. General AURA facts exclude MAX rules on this path.
- [x] Personal Feed shows loaded active goal deadlines and valid scheduled work, links back to Goals/task details, distinguishes unavailable counts/history from empty records and never completes a goal automatically.
- [x] Full regression 1672 passed / 5 skipped; final changed-area 61 passed including two subsequent Feed tests. Three password-gated desktop/compact/phone browser replays passed; Android preparation passed; latest platform build OK. Real providers and live storage were not exercised.
- [ ] Live persistence, real providers/voice/connectors and device installation await available Cloud/accounts/services. Full Muse parity is not certified; no paid services, credential vault or persistent desktop provisioned.
## MAX remaining implementation and verification (25 Dec, current)
- [x] Private timed reminders use existing Cloud workspace storage: future-time validation, owner read/cron due processing, compare-and-set, Upcoming/Feed, edit/complete/cancel and regression tests. No new paid scheduler or device-only storage.
- [x] MAX voice entry uses existing Live transport and quota/auth checks, server-locked MAX identity without action tools, explicit Start consent, mute/speaker/interrupt/end/cleanup and reviewed transcript handoff; startup cancellation and stale callback tests passed.
- [x] Full regression 1657 passed / 5 skipped; final changed-area 44 passed. Real password-gated Chromium desktop/compact/phone checks, reminders/voice unsigned denial, APIs/cron 401, five tabs, goals/connectors/browser/space/install, AURA isolation and opaque dialog backgrounds passed. Android preparation Python test passed. Latest build OK.
- [ ] Live account/persistence/voice/provider and published-device validation blocked: Cloud is confirmed paused; no paid services or provider test calls approved. Persistent personal desktop, mailbox/vault and vendor-approved connector parity cannot be provisioned under current limits.
## MAX complete presentation rebuild (25 Dec, current)
- [x] Replaced old MAX presentation with a dark messaging workspace, centered status, app strip/vector marks and six goal category entries; preserved tasks, Cloud storage, account gates, AURA and Shadow.
- [x] Owner confirmed Meta Muse; inspected actual public chat/menu/goals/feed captures and official tour transcript. No copied Meta brand assets or unverified pixel-perfect claim.
- [x] Chromium passed actual password entry, desktop/compact/phone, five tabs, status and overview, Gmail entry, goal category prefill, Figma setup boundary, unsigned browser/space refusal, Android link, menu and overflow. 81 related tests passed; full regression 1638 passed / 5 skipped; final browser replay and build OK. Unsigned MAX API returned 401 and AURA stayed outside MAX styles.
- [ ] Full Meta parity (persistent computer, mailbox, credential vault, live voice, every connector/action) needs provisioned services and live authorization; no paid provisioning, account bypass or pretend functionality. Website changes await Publish; new Android package requires a subsequent workflow run.
## MAX connected workspace navigation (25 Dec, current)
- [x] Full-page Connectors with 36 options, local code-only app marks, requested-service availability, accessible compact menu with Create a space and supervised browser entry. Website/Google entries never match MCP connections; no account gates changed.
- [x] Chromium passed real password entry, desktop 1280×1800, 890×582 and phone 390×844, menu/space account refusal, connector search and setup boundaries, browser prefill/unsigned refusal, install guidance and other MAX tabs. 46 related tests and one isolated Android-preparation test pass; workflow YAML verified; build OK. No real provider calls.
- [x] Separate Android MAX CI workflow prepared: distinct com.neuron.max identity, published /max target, orange icon, no phone-control plugin/contact/call permissions, no AURA Firebase reuse; existing AURA workflow/tree preserved.
- [ ] Actual MAX APK awaits GitHub Actions Build MAX APK run after code sync; Android SDK compile/device launch not exercised here. Published website changes still require Publish.
- [ ] Actual service authorization/persistent computer/credential vault parity depends on active Cloud, registered providers and real validation; no fake integrations or paid provisioning.

## MAX spacious workspace and expanded connectors (25 Dec, latest)
- [x] Rework MAX into a spacious orange/charcoal workspace with real activity overview and direct approval/upcoming controls; preserve AURA/Shadow and password/account boundaries.
- [x] Expand MAX-only connector options from official sources, clearly separate registration-dependent services, and add custom remote connection with validation.
- [x] Chromium exercised actual password gate, desktop/phone, all five tabs, suggestion/unsigned refusal, direct decisions, expanded search/setup limits and custom validation; controlled account responses checked custom OAuth, disconnect failures/success, Google rows and outage refusal. Sources/limitations updated. Full regression: 1630 passed, 5 skipped; final targeted 43 passed. Build OK. Also checked current 890×582 preview menu/dialog/composer bounds.
- [ ] Full live Muse parity waits on active Cloud/account, provider registrations and owner decision on recurring infrastructure costs; do not buy/provision services.

## MAX connector experience and Muse comparison (25 Dec)
- [ ] Full Muse app/action parity is the owner's target. Public connector inventories conflict; exact in-app availability and account/service provisioning remain unverified. No invented integrations or purchases enabled.
- [x] Restore original orange Bot identity in MAX, shared results and install icons; existing shared-result component uses the same identity (real share link not exercised).
- [x] Bring existing 20-service catalog into MAX with search/categories, connected/pending/error states, permission labels, OAuth connection and explicit disconnect-before-reconnect. Google ready states render configured Gmail/Calendar/Drive controls. Preserve AURA and account gates; shared list/disconnect handlers no longer silently succeed on storage failure.
- [x] Official Muse chat/connector/browser/productivity/finance/VM documentation researched; sourced comparison in .lovable/reviews/max-muse-comparison.md distinguishes verified capabilities from contradictory public directories and MAX partial/service-dependent gaps.
- [x] Chromium: real current-password entry, unsigned connector mutation refusal, orange icon, search/empty result, phone dialog bounds; controlled signed-in responses exercised configured Google controls, pending vs connected, read/write labels, failed/successful disconnect, OAuth popup and outage refusal. 1619 tests passed / 5 skipped; final 31 targeted tests passed after final UI change. Build OK. Real provider authorization/execution and published-domain flow not tested.
- [ ] Live account connections/task execution wait on active Cloud and verified account; persistent VM, purchases, mailbox and full voice need separate provisioned services and permission decisions.

## Temporary website password gate (25 Dec)
- [x] Server-only shared password, encrypted 24-hour versioned cookie, fail-closed missing secrets, global page/API gate and Lock; existing account/paid checks unchanged.
- [x] Full regression: 1612 passed / 5 skipped; 11 changed-area tests passed again. Real browser verified missing-secret fail-closed, phone/no overflow, wrong password, real encrypted fixture-session unlock/reload, Lock, tamper rejection, both AURA/MAX, and unchanged account-required API denial. No paid-provider calls or real owner sign-in.
- [x] Owner saved OWNER_ACCESS_PASSWORD; actual saved-password unlock and Lock passed in the running preview without exposing the secret.
- [x] Superseded on 26 Dec: owner requested removal before source transfer; no password unlock publication needed.
- [x] Owner explicitly requested early removal on 26 Dec; normal account access restored.
## Temporary login hold (25 Dec)
- [x] Open AURA and MAX screens without sign-in; no fake account, private data access or server auth changes. Signed-in accounts retain their existing behavior.
- [x] Chromium verified unsigned AURA entry, blocked chat submission, all five MAX tabs, blocked task start/side-chat save without API mutations, reload and phone preview. 29 targeted tests passed; current build OK, reported utils TS2554 not present in current code. Live AI/data and real signed-in flow not exercised.
## MAX independent app (24 Dec)
- [x] Full independent Chat / Feed / Ideas / Goals / Library shell, original artwork, responsive side rail/bottom nav and five-section status hub; no generated media or AURA/Shadow restyling.
- [x] Side chats, editable objectives/rules and task association in tagged existing owner-private memories records; metadata excluded from model context. No migration applied (Cloud unavailable). Linked tasks become queued only after metadata saves. Continuous messages inherit their conversation, New task detaches; bounded record/history pagination.
- [x] Preserved task engine, steering, pause/resume/stop, repeats, private file downloads, approval queue, revocable sharing and original-icon standalone manifest; existing voice typing connected. No new app-shell service worker or claim of offline/native-store release.
- [x] Full regression 1599 passed / 5 skipped; browser checked desktop/phone, ideas, side-chat create/task, steering, pause/resume/stop, detail levels, goals/context/completion, rules/reload, CSV download bytes, approvals, sharing/revoke, repeats/upcoming, voice typing, installation guidance, failure-closed outage and real unsigned 401. Functional writes/voice used controlled responses, not live-service evidence. Final changed-area tests: 67 passed, including safe batch deletion and foreign-owner/memory-type checks.
- [ ] Live persistence/two-owner RLS, real provider task quality, real voice transcription, app connections and published installation prompt: Lovable Cloud read/migration/sign-in unavailable in this sandbox. Unit/browser fixtures cannot certify these.
- [ ] Muse-equivalent dedicated persistent VM, full-duplex MAX voice, 40+ native connectors, independent agent mailbox, payment cards, always-on proactive feed/timed reminders and reusable scoped approvals were not implemented: require service provisioning, credentials, explicit permission rules and real integration validation. Existing per-action approvals and short-lived computer/web runs are retained, not presented as these capabilities.

## MAX original icon (21 Dec)
- [x] Use the owner's uploaded artwork unchanged in MAX branding, AURA's MAX menu entry and shared results; keep AURA/Shadow icons and task behavior unchanged.
- [x] Chromium verified original artwork loading on desktop/phone, recent-task drawer and MAX-specific tab icon; AURA tab icon retained. Task reads stubbed empty to avoid advancing real jobs or spending provider quota. Related 31 tests passed; build OK. Shared-result branding was not exercised with a real share link.
## Shadow integrated execution upgrade (21 Dec)
- [x] Native multi-point drawing, 2–160 points in one helper call; button released in finally; malformed/out-of-screen paths refused and desktop-version gated.
- [x] Bulk top-level file organization preview/apply; links/hidden/private files excluded; exclusive no-overwrite move, destination verification and cross-drive content digest. Real filesystem fixtures passed.
- [x] Independent 12-round task delegation with current Gemini visual decisions/native file results; code/writing/research remain dedicated think/drafts; shared gates, no policy bypass, Stop/Pause/new-instruction invalidation. Hook and engine tests passed.
- [x] Reduced fixed post-action/typing/drag waits with read-back and strict aiming retained. Full suite 1574 passed / 5 skipped; final changed-area suite 328 passed / 3 skipped; build OK. Chromium checked Shadow hydration/demo and unsigned planner 401. Native drawing scripts exercised with PowerShell stand-in; Windows/Mono aiming skipped (neither runtime installed). Windows selftest now includes real canvas pixels and organization; failures block installer release.
- [ ] Real Windows/provider validation requires external Windows runtime; no universal-perfection claim.
## Shadow visual experience (21 Dec, second design)
- [x] New centered cinematic composition, CSS energy core with orbiting light, layered perspective demo, illustrated feature grid and final download section. No generated images or paid provider calls.
- [x] Existing account/desktop controls and direct installer destination preserved. Global pause, separate demo pause, manual step autoplay stop, hidden-tab pause and reduced-motion support.
- [x] Chromium checked desktop/phone screenshots, manual demo controls, automatic advancement after Play, global pause (including field opacity), reduced motion, no horizontal overflow and both direct installer destinations. Shadow regression 292 passed / 3 skipped; build OK.
## Shadow identity, new page and safe speed (21 Dec)
- [x] Shadow by Neuron across product UI, model identity, controls and desktop overlay; new code-only animated landing with a pause button and interactive demo, direct Windows installer, old download URL redirects.
- [x] Selection/copy skips layout scans (never claims verified); removed 350ms command/window settling delay. Navigation, popup, field, file, strict aiming and approval checks retained. Regression checks select/copy and mixed navigation separately.
- [x] Full regression 1547 passed / 5 skipped; final Shadow suite 292 passed / 3 skipped; build OK. Browser checked interactive demo, pause, reduced motion, phone overflow, old URL redirect and real installer attachment (download cancelled after filename confirmed). Desktop version 13 source ready; external Windows release must build after push.
- [ ] Real Windows voice latency: requires external Windows runtime and a real provider session; no universal-perfection claim.
## Sky Cloud: general task recovery and latency (21 Dec)
- [x] Bounded failed-route memory, two-failure automatic alternative planning (max two per task, once per screen), failed-batch stops and failed-task completion guards; no policy bypass.
- [x] Stable pointer orientation, 35ms fast travel, 4ms fast typing interval, 30ms ordinary post-action wait; verified typing avoids whole-window scan, ordinary clicks avoid a redundant scan, navigation/scroll still observe late changes.
- [x] Full regression: 1545 passed, 5 skipped; final Sky/helper/utils suite: 292 passed, 3 skipped. Actual helper C# compiled with Mono, aiming suite ALL PASS. Actual overlay checked in Chromium on light/dark backgrounds at its hotspot; build OK.
- [ ] Real Windows + real voice verification and version 12 installer: requires the external Windows build after this commit and a real device/session. No perfect-task or measured end-to-end speed claim.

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

## Sky Cloud (18 Dec, rebuilt as a desktop bar)
- [x] Old share-screen page removed. Sky Cloud is a bar at the top of the screen in the AURA desktop app (button next to the profile, or the shortcut), with its own pointer, drawings, notes and review card drawn over the real screen.
- [x] Verified by running the real desktop app here (Linux test display, stand-in for the Windows click helper, scripted model): setup and consent, capture with no picker, ink and notes, × removal, act, password refusal, review, Stop, barge-in, "your mouse wins", minimize, settings, other sites get nothing.
- [ ] Not verified: a real voice session with the real model (no AI keys in this workspace) — pointing accuracy and Telugu behaviour unknown.
- [ ] Not verified: Windows itself — the installer build (GitHub Actions on push), real clicks through the helper, the bar and layer being hidden from the capture, see-through windows.
- [ ] Not built: acting on Mac/Linux, a pointer that leaves the user's own pointer parked, model speed choice, usage notices, memory reset, pausing when the user types in another app.

## Sky Cloud (19 Dec)
- [x] Finish whole tasks without being asked twice (task runner).
- [x] Ask for approval only before pay, permanent delete, install, account changes; sending needs no approval (owner's choice).
- [x] Smooth real pointer; clicks aimed from the names of on-screen controls.
- [x] Completely new look for the dock, on-screen pointer layer, Sky Cloud page and download page (checked in a browser at desktop and phone sizes).
- [x] 1301 tests pass; helper code compiles and its Windows commands parse; Windows self test extended (control list, travelling pointer).
- [ ] Not verified: a real voice session on a Windows laptop (no AI keys or Windows here). Read Aura-selftest.txt from the next installer build; the owner must publish and reinstall the app.
- [x] Second redesign (owner found the first "just OK"): black-glass dock with a living orb and ring of light, new demo screen, both pages, pointer with comet tail and sparks; checked in a browser at laptop and phone sizes.

## Sky Cloud (20 Dec): five upgrades in one build
- [x] Several steps per call (`then`), typing into the right box with a check, app links, reading a window's words, popup naming, recovery rules, task memory in the carry-on reminder.
- [ ] Waits on the owner: publish the site, then install the new Aura-Setup.exe (app version 5) once the Windows build finishes.
- [ ] Not yet run with a real voice session on a Windows laptop; the Windows build self-test covers typing into a box, reading a window and link refusal.

## Sky Cloud (20 Dec): works like a person — ten upgrades in one build
- [x] Thinking: `think` hands planning, careful writing, web search and code to a stronger model on the server (Ultra only); long text travels as drafts.
- [x] Code: writes a whole file, saves it, runs it, reads the output and repairs it.
- [x] Staying on a job: plan kept in the carry-on reminder; "done" with no proof, or after a failed step, is sent back once to be checked.
- [x] Files with no window (find, list, read, write, move, copy, zip, Recycle Bin), commands with output, clipboard, windows side by side, closer look at small icons, keyboard shortcuts for browser and apps.
- [x] 1360 checks pass (many wordings per rule); file and command tools run for real on a stand-in laptop; Windows code compiles and its commands parse; Windows build self-test extended.
- [ ] Not run with a real AI session: this workspace has no AI keys, so the quality of plans, searches and written code is unseen until tried on the published app.
- [ ] Waits on the owner: publish, then install the new Aura-Setup.exe (app version 6). Thinking, search and code writing work after publishing alone; files, commands, clipboard and window layout need the new app.
- [ ] Not built: reading PDF/Word files as text without opening them; acting on Mac.

## Sky Cloud (20 Dec): platform upgrade (safety in the app, checked steps, agents, Cloud mode)
- [x] Asks on the screen before a message, email or post is sent (owner's new choice, replaces "send without asking").
- [x] The desktop app itself judges every step, shows its own approval card (one exact step, used once, expires), limits steps a minute and keeps a record. Run for real with stand-ins for Electron and the Windows helper.
- [x] Each step reported as asked, accepted, done or checked; reviewer before "done" on longer tasks; pause and resume on the dock; task history with every step on the Sky Cloud page.
- [x] Cloud mode on the Sky Cloud page: real status of what is set up, start, pause, resume, stop. Two real cloud tasks run on the owner's account on 20 Dec (one ran Python on the E2B machine and saved dice.csv and a chart); the real reviewer answered correctly on a finished and an unfinished record.
- [x] A cloud task that needs code still runs it on the cloud machine when planning fails (the first real run had written the answer without running anything).
- [x] 1470+ checks pass.
- [ ] Not run on a real Windows laptop with a real voice session: the new approval card, pause button and step checks there. Waits on the owner: publish, then install the new Aura-Setup.exe (app version 7). Publish first: with the old site the new app refuses risky steps instead of asking.
- [ ] Not built: a full cloud desktop you can watch (no connected provider has one), background tasks that click on websites by themselves (that stays in Web Operator, watched), acting on Mac/Linux, the Windows permission prompt (UAC).
- [ ] The dock's new pause button, agent label and "answer on the card" note were not looked at in a running dock, only through the session checks.

## Sky Cloud (20 Dec): hands that land where they are meant to
- [x] Wrong clicks: the laptop lists what can be acted on with its kind; each control gets a number and a step goes to that exact control (and presses nothing if it is gone). A loosely matching name no longer pulls a click away (the "first chat went to the search box" fault, reproduced and fixed in the helper's real code against a made-up chat app).
- [x] Text that would not paste: curly quotes and similar signs ended the text early inside Windows; text now travels encoded. A slow answer from Windows about where the keyboard is no longer reads as "not typed".
- [x] Keys said any way (ctrl+c, Enter, alt+f4, win+d) are one form for the safety rules and are pressed by key code; the Windows key works.
- [x] Scrolling: over the place given or the window in front, a few notches at a time, and the result says when nothing moved.
- [x] Pointer: one pointer on the screen (Sky Cloud's rides on the real one), smooth travel timed by distance; a drawing under the pointer can no longer take the click.
- [x] Speed: the helper's setup is sent to Windows once, not with every step; an app that is already open is noticed at once.
- [x] Working rules rewritten without the two that contradicted each other; 1505 checks pass, the helper's Windows code compiles with the old compiler laptops use and its scripts parse in real PowerShell.
- [ ] Not run on a real Windows laptop or with a real voice session here. The Windows build runs the click, type, curly-quote and aiming checks and publishes the report (Aura-selftest.txt) next to the installer: read it after the build.
- [x] Superseded by app version 9 (below).

## Sky Cloud (20 Dec, later): compared with the open Skydive project (Freefall), its mechanisms brought over
- [x] Compared against github.com/walidboulanouar/freefall at commit 67d3757 (MIT). Its Windows client is a preview that does not click or type yet, so its mechanisms were ported, not its lines.
- [x] Say what you mean: a step can name the thing ("Send", "Search button", "first chat", "last file"); the app finds it in the full list and counts places itself; words that fit several things or nothing press nothing and say so.
- [x] Menus and popups open on top of a window (right-click menu, dropdown) are read and listed first.
- [x] Nothing is pressed while the user still holds Ctrl, Shift, Alt or the Windows key; a drag never leaves the button down.
- [x] Short text is typed as characters and leaves the clipboard alone; long text is pasted and the clipboard put back.
- [x] "Stop" said aloud (English, Telugu, Hindi) stops the task in the app itself; a tool call delivered twice is done once.
- [x] The model is shown 45 controls instead of 60 (fewer words per step); the app keeps up to 120 for finding by description.
- [ ] Not ported: pressing a control through Windows without the pointer, and low-level input hooks. Neither can be run here; a wrong hook would slow the user's mouse.
- [ ] Not run on a real Windows laptop or with a real voice session. The Windows build's self-test now also checks typing without the clipboard and the open-menu list: read Aura-selftest.txt after the build.
- [ ] Waits on the owner: publish, then install the new Aura-Setup.exe (app version 9).

## Sky Cloud (20 Dec, evening): repeated names, words on web pages, speed, the pointer
- [x] Owner's report: it added a product to a cart but could not remove it after a long try, clicks land on whatever, wants more speed, and the orange pointer looks like an ordinary arrow.
- [x] Names that repeat (a Remove under every product, a Join beside every meeting): the list says what each one sits with, and a step can say which with `by` or with the left-over words ("remove wireless mouse").
- [x] Plain words and pictures on a web page that can be pressed without being buttons are listed (kind text, image).
- [x] Every word of a description must be accounted for; a name that holds only some of the words is no longer taken.
- [x] A spot on one named control with the name of another elsewhere presses nothing.
- [x] Faster: shorter pointer travel and pauses; the app looks once after a step and a second time only when nothing changed. The model is shown up to 70 controls.
- [x] New pointer: a glowing drop that flies tip-first, with a ring of light while working. Same on the site.
- [x] Windows self-test now opens a real cart page in Edge, reads it and presses one Remove.
- [ ] Not run on a real Windows laptop or with a real voice session. Read Aura-selftest.txt from the release after the next build (the Edge cart checks are new and have never run).
- [ ] Waits on the owner: publish, then install the new Aura-Setup.exe (app version 10).
