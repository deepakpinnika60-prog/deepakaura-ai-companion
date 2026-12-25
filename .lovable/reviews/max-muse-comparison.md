# MAX–Muse పోలిక — 25 డిసెంబర్ 2026

ఈ పరిశీలన అధికారిక Muse పేజీలు, MAX ప్రస్తుత కోడ్ ఆధారంగా జరిగింది. Muse ఖాతాలో ప్రతి పని స్వయంగా పరీక్షించలేదు. అందుబాటు ప్రాంతం/ఖాతాను బట్టి మారవచ్చని Meta చెబుతోంది. సమాన రూపం అంటే సమాన సామర్థ్యాలు కాదు.

## నిర్ధారించిన Muse వివరాలు

- సాధారణ చాట్, ప్రత్యేక side chats, పని చేస్తుండగా తదుపరి సూచనలు, ఫైళ్లు, రిమైండర్లు: [Meta ప్రారంభ మార్గదర్శకం](https://www.meta.com/help/superintelligence/1331373868832401/).
- యాప్ కనెక్షన్లను ఎంచుకోవడం, అధికారిక ఖాతా అనుమతి, తీసివేయడం, ముఖ్యమైన మార్పుల ముందు approval: [Meta Connectors](https://www.meta.com/help/superintelligence/1687253048996149/).
- browserలో ఫారమ్‌లు, బుకింగ్‌లు, కొనుగోళ్లు, ధరల మార్పు పరిశీలన; Open browser, Take control, Stop; credentials store: [Meta browsing guide](https://www.meta.com/help/superintelligence/2124746764949121/).
- వ్యక్తిగత persistent Linux VM, వాయిస్, మొబైల్/డెస్క్‌టాప్/WhatsApp: [అధికారిక Muse పేజీ](https://ai.meta.com/muse/).
- read/write permissions వేరు, ముఖ్యమైన పనులకు అనుమతి, తప్పులు జరగవచ్చనే హెచ్చరిక: [Meta guidance](https://www.meta.com/help/superintelligence/1385290430137537/).
- Feed / Ideas / Goals / Library తెరల వివరాలకు [స్వతంత్ర screen guide](https://smartscope.blog/en/blog/meta-muse-screen-guide-features-main-chat-feed-2026/) ఉంది; ఐదు ట్యాబ్‌ల ప్రతి సూక్ష్మ ప్రవర్తనకు పూర్తి అధికారిక specification దొరకలేదు.

గత సంభాషణలో చెప్పిన ఖచ్చితమైన connector సంఖ్యలు, ధరలు, Sentinel వంటి పేర్లను ఈ పరిశీలనలో నిర్ధారించలేదు; అమలు హామీలుగా తీసుకోలేదు.

## MAXలో స్థితి

| అవసరం | MAXలో ఆధారం / స్థితి | ఈ మార్పు |
|---|---|---|
| స్వతంత్ర గుర్తింపు | MAX shell, స్వంత manifest | పాత ఆరెంజ్ Bot తిరిగి; AURA/Shadow unchanged |
| ఐదు ప్రధాన తెరలు | Chat, Feed, Ideas, Goals, Library | ఇప్పటికే ఉన్నాయి; సంరక్షించాం |
| ప్రధాన చాట్ / side chats | owner-private workspace metadata, parent tasks | ఇప్పటికే ఉన్నాయి; live persistence ఈసారి పరీక్షించలేదు |
| పని మధ్యలో సూచనలు | steer / pause / resume / stop | ఇప్పటికే ఉన్నాయి |
| యాప్‌ల కనెక్షన్లు | MCP catalog, owner-scoped routes, maxApps engine | MAXలోనే catalog, search, categories, connected/pending/error states, authorization, disconnect, action permission labels |
| Gmail / Calendar / Drive | per-user Google connections, read tools, approved actions | configured services మాత్రమే చూపింపు; missing setup/unauthenticated పరిస్థితి స్పష్టం |
| యాప్‌లలో పరిశోధన | maxApps.server read-only tool selection | ఇప్పటికే ఉంది; నిజమైన ఖాతా పని ఈసారి జరపలేదు |
| యాప్‌లో మార్పులు | proposeAppActions + per-action approval | automatic writes చేర్చలేదు; existing approval retained |
| సుదీర్ఘ background tasks | MAX lease + Inngest/cron + open page driver | Cloud active కావాలి |
| Goals, rules, library | existing memories metadata + private artifacts | Cloud active కావాలి |
| proactive feed | stored-task activity | Muse personal inbox/news feedతో సమానం కాదు |
| timed reminders | daily/weekly repeats, goal dates | goal date timed reminder కాదు; dedicated reminder delivery లేదు |
| computer | throwaway E2B execution per step | persistent VM / full shared desktop కాదు |
| browser | existing MaxWebRun/operator guarded flow | Muse full browser + secure credentials storeకి సమానం కాదు |
| voice | DictationMic | full-duplex MAX voice కాదు |
| agent mailbox / payment cards | ఈ కొత్త UIలో లేవు | provider, costs, user authorization అవసరం; కల్పించలేదు |
| shopping/booking completion | existing safety stops | final purchase/payment ఆటోమేషన్ లేదు |
| platform apps | manifest + existing AURA Android wrapper | separate MAX native apps/WhatsApp agent delivery కాదు |

## సరళీకరణ

MAXలో యాప్‌లను కలపడానికి AURA Plugins తెరకు పంపడం తీసేశాం. కొత్త MAX connector తెరలో కల్పిత emails, charts, demo outputs చూపించం. ఉన్న పని modes/data తొలగించలేదు: అవి అనవసరమని యజమాని నిర్ధారించలేదు.

## పరీక్ష పరిమితులు

ఖాతా కనెక్షన్ల browser పరీక్షలు నియంత్రిత service responsesతో మాత్రమే. పాస్‌వర్డ్ gate నిజమైన ప్రస్తుత serverతో పరీక్షించాం. వాటిని Google OAuth/Canva authorization, real task quality, payment లేదా two-user live isolation విజయంగా పరిగణించకూడదు. పాస్‌వర్డ్ gate account identity ఇవ్వదు; Cloud offలో private connections ఆన్ చేయం.

## మిగిలినవి

నిజమైన యాప్ authorization/పని పరీక్షలకు active Lovable Cloud, verified account కావాలి. Persistent VM, secure credential vault, purchase/payment integrations, mailbox, live voice, proactive reminder serviceకి సంబంధిత సేవలు మరియు అనుమతులు విడిగా అవసరం. యజమాని స్పష్టం చేశారు: Museలోని అన్ని యాప్‌లు, అన్ని పనులే లక్ష్యం; ఒక చిన్న subset కాదు.

## మొత్తం connector జాబితాపై పరిశోధన పరిమితి

పబ్లిక్ డైరెక్టరీల సంఖ్యలు ఒకేలా లేవు: [superagnt](https://www.superagnt.com/muse/connectors), [Drew Mailen](https://www.drewmailen.com/muse-connector-directory), [Sprites](https://www.sprites.ai/muse/connectors) live/announced/reportedలను వేర్వేరుగా లెక్కిస్తున్నాయి. ఇవి MAXకు పనిచేసే APIs లేదా authorization హామీ కావు. అధికారిక in-app directory చూడకుండా అన్ని Muse connections నిర్ధారించామని చెప్పలేం.

Meta productivity పేజీ email organizing/sending, calendar rescheduling, customer-service browser work, file organizingను పేర్కొంటుంది: [productivity](https://ai.meta.com/muse/productivity/). Finance పేజీ Plaid ద్వారా bank statements, budgets, subscription cancellation, Marketplace పనులను పేర్కొంటుంది: [finance](https://ai.meta.com/muse/finance/). ఇవి MAXలో కొత్తగా అమలు కాలేదు.

### సేవల వారీగా మిగిలిన ప్రధాన పనులు

- Email/calendar/files: MAXలో Google read/approved write paths ఉన్నాయి; inbox-wide monitoring, automatic rescheduling, bulk organizing liveగా ధృవీకరించలేదు.
- Meta social/business: Facebook, Instagram, Threads, Messenger, business assetsకి సంబంధిత app registrations, user scopes, review/authorization అవసరం; Muse native account linkను MAX ఉపయోగించలేడు.
- Finance: bank connectors, payment execution, subscriptions cancel చేయడం కోసం finance providers + user authorization; catalog card పెట్టడం సరిపోదు.
- Retail/travel/booking: ప్రాంతాల వారీ partner APIs/ఖాతాలు, secure browser credentials, final-action approval. కేవలం browser research మాత్రమే completion కాదు.
- Health/fitness: device health permissions, compatible native clients/provider integrations; websiteకు sensor/health access ఉందని ఊహించరాదు.
- Desktop/local files: Shadow వేరు product; MAXకు దాని OS permissions స్వయంగా ఇవ్వలేదు.
- Notifications/voice: existing task alerts/dictation != guaranteed proactive agent/full-duplex voice.

ఈ turnలో నిజంగా మారినది: పాత orange identity, MAXలోనే existing connector management, failure/permission visibility. కొత్త external accounts provision చేయలేదు; paid provider calls చేయలేదు.

## తాజా మెరుగుదల — 25 డిసెంబర్ 2026

మళ్లీ చదివిన అధికారిక మూలాలు: [Muse ప్రారంభ మార్గదర్శకం](https://www.meta.com/help/superintelligence/1331373868832401/), [Connectors](https://www.meta.com/help/superintelligence/1687253048996149/), [అనుమతులు](https://www.meta.com/help/superintelligence/1385290430137537/), [ప్రత్యేక మెయిల్ చిరునామా](https://www.meta.com/help/superintelligence/1149305437517250/), [Macలో చర్యలు](https://www.meta.com/help/superintelligence/1126304576638594/), [Muse](https://muse.ai/). ఈ మూలాలు పూర్తి Muse connector inventory ఇవ్వలేదు. ఖచ్చితమైన మొత్తం సంఖ్య లేదా అన్నీ సమానంగా పనిచేస్తున్నాయనే వాదన చేయలేదు.

MAX రూపాన్ని ఆరెంజ్–చార్కోల్ రంగుల్లో విస్తరించాం: పెద్ద శీర్షిక, పెద్ద రచన పెట్టె, స్పష్టమైన చాట్/Feed/Ideas/Goals/Library, నేరుగా Connectors, పెద్ద తెరలో నిజమైన loaded-task activity, decisions, upcoming repeats, recent work. Signed-out స్థితిలో గణాంకాలకు ‘—’; పని పూర్తి అయినట్టు కల్పిత సమాచారం లేదు. AURA/Shadow రూపం మార్చలేదు.

MAX-only catalog: 20 ప్రస్తుత ఎంపికలకు Todoist, Intercom US, Intercom EU, Figma, Slack, Box చేర్చాం — మొత్తం 26 ఎంపికలు; అవన్నీ enable అయినవి కాదు. Todoist/Intercom తమ అధికారిక endpoints ద్వారా existing authenticated connection flow వాడతాయి. Figma client approval, Slack registered app, Box admin credentials అవసరంగా చూపించాం; అవి Connect button ద్వారా bypass కావు. Gmail/Calendar/Drive configured rows వేరు. అధికారిక HTTPS MCP linkతో మరో app చేర్చవచ్చు; keys/passwords/query parameters/local addresses తిరస్కరిస్తుంది, server host validation అలాగే ఉంటుంది.

కొత్త సేవల మూలాలు:
- [Todoist](https://developer.todoist.com/api/v1/todoist-mcp.md)
- [Intercom US/EU](https://developers.intercom.com/docs/guides/mcp)
- [Figma client approval](https://developers.figma.com/docs/figma-mcp-server/remote-server-installation/)
- [Slack registration requirement](https://docs.slack.dev/ai/slack-mcp-server/connect-to-harnesses/)
- [Box admin setup](https://developer.box.com/guides/box-mcp/setup)

ప్రస్తుత Lovable Cloud స్థితిని toolతో తనిఖీ చేశాం: నిలిపివేయబడింది. దాంతో real account authorization/private tasks/persistence పరీక్షలు జరగవు. ప్రత్యేక persistent VM, పూర్తి voice, independent mailbox, exact scheduled reminder delivery, purchases/payment cards, Muse పూర్తి connector parity పూర్తి కాలేదు. ఇవి పేరు/రూపం చేర్చి పని చేస్తున్నట్టు చెప్పలేం; provider provisioning, account/Cloud availability, cost approval మరియు నిజమైన service verification అవసరం. చెల్లింపు సేవలు ఆన్ చేయలేదు.

తాజా Chromium పరీక్ష: నిజమైన saved-password gate, desktop 1280×1800, phone 390×844, అన్ని ఐదు ట్యాబ్‌లు, task suggestion, unsigned start refusal, direct decisions panel, expanded connector search, setup-required disabled state, custom unsafe-link refusal. నియంత్రిత account responsesతో connected/pending/action-permission labels, failed and successful disconnect, custom authorization popup, Google configured rows, service outage refusal పరీక్షించాం. ఇవి నిజమైన Todoist/Intercom/Google authorization విజయంగా పరిగణించకూడదు. Agent screenshotsను స్వయంగా చూసింది; బాహ్య మానవ సమీక్ష జరగలేదు. ప్రచురించిన వెబ్‌సైట్ ఈ మార్పులతో పరీక్షించలేదు.

పూర్తి regression: 1,630 పాస్, 5 skipped; చివరి సంబంధిత 43 పాస్. తాజా build OK. 890×582 ప్రివ్యూలో మెనూ, connector dialog, composer bounds కూడా పాస్.


## Connected MAX workspace — 25 Dec, current

Re-read [Meta Connectors](https://www.meta.com/help/superintelligence/1687253048996149/) and [Meta browser guidance](https://www.meta.com/help/superintelligence/2124746764949121/). MAX now has a full-page Connectors view, main-chat/Feed/Ideas/Goals/Library hamburger menu, Create a space using existing conversation storage, and an Open browser surface using the existing supervised Operator. Tabs keep its mounted browser state; passwords/OTP remain in browser takeover, never a new chat credential vault. No persistent VM was provisioned.

The catalog has 36 options, NOT 36 live integrations. Gmail/Calendar/Drive use existing Google authorization; Sheets reads through existing Drive tools, not new cell-write APIs. Contacts and Zomato/Instagram/Facebook/Threads are explicitly website-access entries, not authorized accounts. Swiggy is setup-blocked: [official platform onboarding](https://mcp.swiggy.com/builders/docs/start/enterprise/) and [delegated authorization](https://mcp.swiggy.com/builders/docs/start/enterprise/delegated-auth/) require provider registration. [Sheets scopes](https://developers.google.com/workspace/sheets/api/scopes), [Meta permissions](https://developers.facebook.com/documentation/development/permissions), [Zomato policy](https://www.zomato.com/policies/api-policy/) were read. Each service has a local vector/letter mark, not a fetched official logo or generated image. Website links are user-opened; no account data was transmitted during this turn.

Separate Android MAX packaging is prepared in Build MAX APK: distinct application ID and launch icon, published /max URL, minimal permissions without AURA's phone-control plugin. A Python test prepares a temporary Android copy and verifies isolation from AURA. Two tests exercise Capacitor configuration. Workflow YAML parses. No Android SDK build or installed-device run was performed; no APK exists until GitHub Actions succeeds. The install dialog links to that workflow and explains the distinction.

Verified: 46 related Vitest tests; one Python Android-preparation test; actual password-gated Chromium at 1280×1800, 890×582 and 390×844; menu, space save refusal without account, connector setup/website vs account boundaries, search, browser prefill and unsigned refusal, other MAX screens, download guidance and no horizontal overflow. Build OK. No real service authorization, provider execution, Cloud persistence or published-domain test was performed. Existing quotas, paid-account checks and approvals remain intact; no additional services purchased or provisioned. Full Muse parity remains incomplete and cannot be inferred from catalog additions.

## Meta Muse visual rebuild — 25 Dec, latest

Owner confirmed Meta Muse and asked for agent-found web references. Read the [public 62-screen gallery](https://www.marvlous.com/ios/muse), inspected its actual chat/menu/goals/feed captures, and read the [official Muse tour](https://www.youtube.com/watch?v=wHn0hTjvFoo) transcript. Public captures show a dark messaging canvas, rounded agent bubbles, centered agent/status control, five-tab menu/bottom navigation and goal categories. These are public visual references, not a complete private product specification. No Meta app account was accessed. The captures were downloaded only into /tmp for inspection, not embedded or uploaded.

Replaced the earlier orange-charcoal marketing presentation with a black/gray messaging workspace, centered MAX status, rounded introduction messages, compact suggestions, app connection strip, light-vector app marks on white tiles and six goal category entries. MAX's own orange identity remains: no Meta avatar/brand assets reused. Goals open the existing editable goal form. Workspace overview is explicitly toggled rather than always occupying a third column. Five tabs, side chats, private saved tasks, approvals, browser checkpoints, downloads and Android target remain on the same implementation and Cloud architecture. AURA and Shadow are unchanged.

Chromium passed real saved-password entry, desktop 1280x1800, compact 889x582 and phone 390x844; five tabs, status dialog, overview show/hide, Gmail entry, goal category prefill, Figma setup boundary, browser and space unsigned refusal, Android workflow destination, menu navigation and no horizontal overflow. Screenshots were inspected. No runtime page errors were recorded. Initial related regression: 81 tests passed. No real account authorization, provider execution, persistence or published website validation was performed.

Full Muse parity is NOT complete: persistent shared Linux computer, independent mailbox, credential vault, full-duplex MAX voice and every Meta connector/action are not created by this presentation rebuild. Provisioning remains unapproved under the owner's free-only constraint; live account execution still needs working account services. No purchases, new paid services, migrations, data deletions or identity bypasses were performed. The reported src/pages/NotFound.tsx and navItems access are absent from this project; current build checks passed, so no fictitious NotFound patch was added.

Final validation: full regression 1638 passed / 5 skipped (154 passing test files, one skipped). Browser replay after the last stylesheet edit passed, including real unsigned MAX API 401 and AURA non-MAX isolation. Latest platform build OK. The introductory MAX messages are static orientation copy, not claimed AI responses or completed work.

## Remaining MAX implementation — 25 Dec, latest

Rechecked actual Cloud lifecycle: paused; auth/database calls are unavailable. Listing managed schedules failed because storage is unavailable; the existing MAX cron route was reused, but its schedule registration could not be revalidated. No new scheduler, paid service, account bypass or migration was created.

Implemented private timed reminders in the existing owner-scoped workspace records: canonical UTC due time, future-only creation/rescheduling, server-only due state, completion/cancellation/editing, Upcoming and Feed. Owner reads and the authenticated MAX cron settle at most 50 due records with content compare-and-set, so concurrent cron/owner cancellation cannot overwrite a changed reminder. Reminders appear in app; no exact-minute email, Telegram or phone push delivery is claimed. Existing task repeats remain separate from reminders.

Implemented Talk to MAX via the existing Gemini Live transport, same server auth/trial checks, and a MAX-only locked prompt with zero action tools. Opening the dialog requests no microphone or provider; Start requires a verified account and explicit tap. Camera is never requested. Mute, speaker mute, interrupt, End and cleanup are present; ending startup invalidates late updates. Voice requests are reviewed then explicitly moved to the task composer, never automatically executed. No provider switch or AI Gateway calls were added. This is integration code, not proof of an audible live session.

Browser verification used the actual password gate at 1280x1800, 889x582 and 390x844. MAX voice/reminder unsigned refusal, Upcoming/Feed/menu, new reminder form and scoped opaque dialog backgrounds passed. Existing five tabs, goals, connectors, setup limits, supervised browser, side-chat refusal, install destination and AURA isolation passed again. Unsigned reminder/Live/cron calls returned 401. One isolated Android preparation test passed. Real signed-in storage, provider audio, published site and installed APK remain unverified due to paused Cloud, absent provisioned services and no live-provider test approval.

Reviewed existing mail/computer paths: Google Gmail reads/drafts/sends already exist via user authorization; alternate AURA sender requires Resend and a verified sender address, not a new personal inbox. Code execution uses short-lived cloud sandboxes, not a persistent personal desktop. Full Meta Muse mailbox, credential vault, persistent shared Linux desktop, every vendor-approved connector, automatic chat-to-all-actions and exact external reminders remain incomplete; these were not replaced with pretend UI. No user data deleted or unrelated findings changed.

Final results for this change: full regression 1657 passed / 5 skipped across 159 passing test files; final changed-area 44 tests passed. Platform build OK after final edits. Browser screenshots confirmed opaque MAX dialogs and readable phone controls. No real provider/audio or signed-in Cloud persistence validation was possible.

## Non-Cloud gap closure — 25 Dec, latest request

The attached context1227 instructions request completion and testing beyond the diagnostic text. The reported src/pages/NotFound.tsx is absent; no imaginary error patch was made. Cloud status was checked again and is paused. No attempt was made to resume, replace storage, spend paid-provider quota or bypass identity.

Employee preferences now use validated employee records through the existing owner-scoped workspace API instead of localStorage. Explicit Save requires a verified account and fully loaded workspace, failed writes keep the draft, in-flight saves disable editing/switching, and an employee record cannot be converted into another employee's setup. Existing on-device preferences are not automatically imported or erased. No new schema is required; record content is already stored as text.

The engine reads MAX working rules separately from ranked general facts on every step, ordered and owner-filtered with bounded limits/context. A read failure stops the step before model work rather than silently ignoring preferences. Rules are contextual preferences, not authority to bypass safety/tool restrictions. Feed now shows active goal deadlines, linked completed-task counts without automatically completing the goal, and valid scheduled repeats with navigation to the real goal/task. Unavailable account history displays dashes and an account explanation, not zero completed work.

Verification: full regression 1672 passed / 5 skipped across 162 passing files; final targeted 61 passed, including two Feed interaction tests added after the full run. Actual password-gated Chromium replays at 1280x1800, 889x582 and 390x844 passed employee unsigned-save/device-storage refusal, unavailable Feed, five tabs, goals, connectors/setup limits, browser, space, voice/reminders, API/cron 401 and AURA isolation. Android preparation test passed; latest platform build OK. Browser locator failure was corrected to the full actual disclosure label; no production logic was changed to satisfy that locator.

Still incomplete, not just waiting for Cloud: a persistent personal desktop, independently provisioned mailbox, credential vault, payment/retail/health providers and all vendor-authorized actions. Existing Gmail/approved mail paths and short-lived computer steps are not these products. Provisioning needs supported services, registrations/credentials and any required spending approval. Live account persistence, voice audio, real connector execution, published-domain behavior and installed APK were not tested. Cloud restoration alone cannot certify service parity or guarantee no future issues.

## Hard failure/concurrency verification — 25 Dec, context3267

The attached request asks for remaining non-Cloud work and hard tests, not a fabricated src/App.tsx fix. No Cloud lifecycle, schema, account or external-service changes were made; no paid-provider calls, images or unrelated findings were touched.

Approval queues now use task plus action values as identity rather than array references, preserving reviewed edits and decisions across ordinary refreshes. Previously sent-history read failures block sending and expose Retry; a synchronous lock blocks overlapping bulk/individual taps. Late responses from a replaced task/history cannot mark another task complete. Gmail draft outcomes remain drafts. Batch approvals stop on the first failure or uncertain result instead of continuing blindly. Missing/malformed responses and generic Google failures never automatically switch senders; only a server-confirmed missing/reconnect-required connection permits fallback.

Gmail task-card sends validate the owner's completed task and its proposed recipient, then reserve the existing max_sent_mail task/address guard before calling Google. Concurrent attempts or reopening a reserved card cannot call Google twice through this path. Fallback email refuses unreadable daily history and distinguishes storage failure from a unique conflict; network/5xx ambiguity retains its guard. A history record is displayed as recorded, not falsely certified as delivered. These rules were tested with controlled unique-conflict/storage/provider responses; live table constraints, provider authorization and real delivery were not validated.

Feed, Upcoming and overview share validated schedule ordering by actual timestamp with ID ties, fixing offset-date lexical ordering and invalid Upcoming dates. Stress cases cover 350-generation follow-up chains and cycles, separate spaces, multilingual/injected-looking text as data and damaged records. Real Chromium also exposed delayed voice-dialog closure during rapid tab changes; explicit navigation now closes voice without a late effect erasing a newly opened dialog.

Verification: final full regression 1712 passed / 5 skipped, 167 passing test files. Actual saved-password unlock and Chromium desktop 1280×1800, compact 890×582 and phone 390×844 passed five tabs, unsigned voice/reminder/API refusal, controlled history failure/retry, a reviewed draft with one request and no automatic fallback on uncertainty, phone approval-card screenshots and AURA isolation. No page errors; platform build OK. Browser fixtures are not signed-in/live service evidence. Published-domain and physical Android APK launch, audible voice, live saves/connectors and delivery remain untested.

Still service-dependent and incomplete: persistent personal computer, independent mailbox/credential vault, every vendor-approved action and exact external reminders. No paid services or fake replacements were enabled, and complete Muse parity is not claimed.

Final changed-area replay: 98 tests passed across 15 files after strengthening successful bulk-send assertions. The repeatable browser check is retained in src/test/auraMaxWorkspace.browser.py; screenshots stay under /tmp/browser, not the repository.
