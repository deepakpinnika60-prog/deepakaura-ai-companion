# AURA చాట్ upgrades — అమలు ప్రణాళిక

## పరిశీలనలో తెలిసినవి
- చూపిన `src/pages/Index.tsx` ఈ ప్రాజెక్టులో లేదు; అసలు హోమ్ పేజీ `src/routes/index.tsx`. అందువల్ల ఆ `currentUser` error‌కు సంబంధం లేని మార్పు చేయను.
- Canvasలో పత్రాలు మార్చడం, సేవ్ చేయడం, డౌన్‌లోడ్ చేయడం ఇప్పటికే ఉన్నాయి; కానీ desktop పక్కపక్కన చూపడం, artifacts ఆటోమేటిక్‌గా తెరవడం లేవు.
- చాట్‌లో ముందస్తు web search, reasoning verification ఉన్నాయి; ఆధారాలను చూసి మరో search చేసే loop, ప్రత్యేక thinking ఎంపిక లేవు.
- E2B Python అమలు MAXలో ఉంది; సాధారణ చాట్‌కు ఇంకా కలపాలి.
- Fleetలో failover ఉంది; model-specific cooldown ఇంకా లేదు. ఈ పరిశీలనలో కొత్త build/runtime log entries అందుబాటులో లేవు.

## దశలు
1. **నమ్మకమైన provider fallback:** 404/410/429 వచ్చిన modelను తాత్కాలికంగా పక్కన పెట్టి తదుపరి provider ప్రయత్నించాలి. Lite/Ultra credentials కలవకూడదు; codingకు dedicated coding key మాత్రమే. విజయవంతమైన fallbackను మొత్తం చాట్ విఫలమైనట్లు report చేయకూడదు.
2. **AURA Think + మళ్లీ వెతికే చాట్:** facts/comparisons కోసం sources పరిశీలించి అవసరమైనప్పుడు targeted follow-up search చేయాలి; గరిష్ఠంగా రెండు searchesతో ప్రారంభించి సమయం, tokensకు పరిమితులు ఉంచాలి. సాధారణ ప్రశ్నలకు అదనపు loop ఉండదు. చాట్‌లో పని స్థితి మాత్రమే చూపాలి; అంతర్గత reasoning బయటకు చూపకూడదు. ఒక సెకనులోపు స్పందన లక్ష్యం మాత్రమే—provider/network వల్ల హామీ ఇవ్వలేము.
3. **Canvas / Artifacts:** ఉన్న Canvas సేవ్/సవరణలను కొనసాగిస్తూ desktopలో collapsible పక్క panel, phoneలో bottom drawer. పూర్తి code files, HTML/SVG demos, పెద్ద structured documents వచ్చినప్పుడు తెరవాలి; చిన్న snippetsకు అనవసరంగా తెరవకూడదు. Code/Live Preview, syntax highlighting, copy, download ఉండాలి. Previewకు app cookies/storage చేరకుండా sandbox ఉండాలి; కొత్త site publishing builder చేయను.
4. **చాట్‌లో Data Analyst:** CSV/JSON/Excel అసలు fileను owner-private storage ద్వారా E2Bకి ఇవ్వాలి; extracted textను పూర్తి datasetగా భావించకూడదు. Coding keyతో Python సిద్ధం చేసి, ఉన్న HTTPS runnerను వాడాలి. నిజంగా అమలైన stdout, errors, tables, charts/files మాత్రమే చూపాలి; sandboxను చివర్లో మూసివేయాలి. ఇప్పటికే ఉన్న file limits కొనసాగాలి.
5. **తనిఖీ:** focused tests, signed-in chatలో follow-up search, Think ఎంపిక, నిజమైన చిన్న CSV calculation/chart, Canvas preview/copy/download/save/reopen. Desktop, ప్రస్తుత 1068×582 పరిమాణం, phoneలో text/composer alignment చూడాలి; MAX, Meetings, login/logout regression tests నడపాలి. Live పరీక్షలో provider quota/key సమస్య ఉంటే స్పష్టంగా చెప్పాలి.

## ఫైల్‌వారీ సాంకేతిక మార్పులు
| ఫైల్ | మార్పు |
|---|---|
| `src/lib/auraFleet.server.ts`, `src/lib/auraFleet.test.ts` | Tierను request-localగా ఉంచడం; tier/provider/model cooldown, Retry-After, abort/timeouts, key-isolation/failover tests. |
| `src/lib/chatAgent.server.ts` + tests (కొత్తవి) | Bounded search/evaluate/follow-up orchestration; Tavily primary, ఉన్న keyless fallback; private uploadsను web searchకు పంపకపోవడం. |
| `src/routes/api/jarvis-chat.ts` | Auth/plan checksను paid callsకు ముందే ఉంచడం; Think/data inputs validate చేయడం; work ప్రారంభానికి ముందే stream తెరవడం; sources/status/output events. |
| `src/lib/chatStream.server.ts` + tests | Agent preparation, execution/status events, cancellation, reasoning budget; fast path కొనసాగించడం; విఫలమైన/అసంపూర్ణ runను successగా చూపకపోవడం. |
| `src/lib/chatData.server.ts` + tests (కొత్తవి) | Owner-validated file reads, bounded Python generation/execution, private artifact saves; E2B credentials serverలోనే. |
| `src/lib/maxComputer.server.ts` | Existing APIను compatibleగా ఉంచి chat cancellationకు అవసరమైన optional support మాత్రమే; MAX job ప్రవర్తన మార్చకూడదు. |
| `src/components/ChatWorkspace.tsx`, `src/components/ChatArtifacts.tsx` (కొత్తది), `src/lib/chatArtifacts.ts` + tests (కొత్తవి) | Existing Canvasతో artifacts/save integration; safe detection, file selection, code/preview controls, isolated iframe. |
| `src/routes/index.tsx`, అవసరమైతే `src/lib/docExtract.ts` | Stream events consume చేయడం; Think toggle; original data-file upload; panel/drawer state, inline outputs. ఉన్న home/composer, Projects, ratings నిలుపుకోవడం. |
| `src/styles.css` | కొత్త panel/status styles అవసరమైనంత మాత్రమే; graphite/copper semantic tokens, serif headings, `.aura-desk-frame`, `lg` split నిలుపుకోవడం. |
| `AGENTS.md`, `roadmap.md` | కొత్త structural rules, దశల completion/verification నమోదు. |

## మార్చనివి
- Lovable AI Gateway వాడను; Vault bridge, external provider routingనే కొనసాగిస్తాను.
- MAX, Operator, Meetings, Live ప్రత్యేక screens తొలగించను.
- Payments, Telegram approvals, meeting bot lifecycle, login విధానం, app-store release మార్చను.
- అదనపు provider ఖర్చు తగ్గించడానికి bounded calls; అన్ని ప్రశ్నలకు Deep Think లేదా Python అమలు చేయను.