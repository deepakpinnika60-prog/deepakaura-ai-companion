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
