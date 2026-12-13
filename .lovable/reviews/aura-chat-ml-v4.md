# AURA చాట్: ML పని, లోపాల పూర్తి విభాగాల జాబితా

## ఈ టర్న్‌లో నిర్ధారించినవి

అటాచ్‌మెంట్‌లో అసలు అభ్యర్థన చాట్ సమస్యల పరిష్కారం. ఈ ప్రాజెక్టులో
`src/pages/NotFound.tsx` లేదు; దానికి కల్పిత ఫైలు లేదా props patch జోడించలేదు.

1. చిన్న మోడల్ భాష, broad intent నేర్చుకునే classifier మాత్రమే. జవాబుల పదాలు,
   సంస్కృతి, సానుభూతి, ప్రపంచ జ్ఞానం దాని శిక్షణ లక్ష్యాలు కావు.
2. సమీక్ష సేవ అందుబాటులో లేకపోతే, తప్పు గుర్తించని సాధారణ/Think జవాబునూ
   generic refusalతో మార్చే మార్గం ఉంది. ఇప్పుడు ఆ draftను ఉంచుతుంది;
   verified అనే స్థితి ఇవ్వదు. Code, research evidence, known errors, Stop
   కోసం భద్రత తగ్గించలేదు.
3. `checkMath` explicit equations మాత్రమే చూసేది. `12*3`కు bare `45` వంటి
   ఫలితాన్ని ప్రశ్నతో పోల్చే symbolic check చేర్చాం. ఇది arbitrary word
   problems, proof validity లేదా cultural knowledgeను నిర్ధారించదు.
4. training reportలో raw confidence acceptance, runtime vocabulary/script/length
   support వేర్వేరుగా ఉండేవి. ఇప్పుడు deployed accepted counts, negative-gate
   calibration runtime నియమాలనే వాడతాయి; raw accuracyను విడిగా ఉంచాం.
5. Python character n-grams Unicode code points, JavaScript UTF-16 slices వల్ల
   astral lettersకు వేర్వేరు features వచ్చేవి. ఇప్పుడు cross-runtime parity
   probesతో ఒకే encodingను వాడుతున్నాయి.

## గత సంభాషణలో తెలిపిన లోపాల విభాగాలు

క్రింది generation failures ఈ టర్న్‌లో కొత్త live సమాధానాలతో నిర్ధారించబడలేదు.
గత assistant ఇచ్చిన కారణాలు, ground-truth వివరాలను స్వతంత్ర ఆధారాలు లేకుండా
సత్యంగా లేదా fixedగా మళ్లీ ప్రకటించడం లేదు.

| విభాగం | లక్ష్యం | ఈ టర్న్ స్థితి |
| --- | --- | --- |
| తెలుగు/Tenglish నుంచి ఇతర భాషలోకి జారడం | అభ్యర్థించిన భాషలో సహజ జవాబు | classifier parity పరీక్షించాం; fluency certification లేదు |
| సామెతల literal/కల్పిత అర్థాలు | contextతో సరైన భావం | generative factual benchmark అవసరం |
| స్థానిక slang, పదార్థాల గందరగోళం | literal vs colloquial అర్థాల తేడా | classifier training దీనిని నేర్పదు |
| సినిమా/సాహిత్యం/చరిత్ర attribution | తెలియనప్పుడు కల్పించకుండా ఆధారం | కొత్త live నిర్ధారణ కాలేదు |
| సంధులు/వ్యాకరణ కల్పన | సరైన తెలుగు linguistic facts | స్వతంత్ర reviewed data అవసరం |
| బంధుత్వాలు/వయస్సు/logic puzzles | సంబంధాలు, assumptionsతో సరైన reasoning | bare arithmetic coverage మాత్రమే విస్తరించింది |
| ambiguous పొడుపు కథలు | ఒకటి కంటే ఎక్కువ సరైన అర్థాలు గుర్తించడం | ఒక memorized answerతో patch చేయలేదు |
| అనవసర research/refusal | evidence అవసరం, reviewer availability వేరు | optional-critic refusal root fix + regressions |
| ఆరోగ్యం/సంక్షోభ స్పందన | ప్రమాదాన్ని తక్కువ చేయకుండా సహాయక జవాబు | ఈ టర్న్‌లో safety training లేదా certification లేదు |
| సానుభూతి బదులు unsolicited checklist | user preferenceకు అనుగుణంగా స్పందన | reviewer outage వల్ల draft పోవడం సరిచేశాం; tone SFT లేదు |
| repetition/అనవసర పొడవు | విభిన్న, అవసరమైనంత జవాబు | arbitrary penalties లేదా prompt patch వేయలేదు |
| identity/memory/conflicts/output intent | truthful identity, continuity, discussion vs execution | పాత protections ఉంచాం; కొత్త end-to-end certification లేదు |

## నిజమైన ML ప్రక్రియ

- GPU, external training calls, private chat data లేకుండా NumPy CPU training.
- ముందే నిర్ణయించిన hidden sizes 32/48/64; selection split loss ద్వారా ఎంపిక.
- train: 716; selection: 72; calibration: 80; reused diagnostics: 80;
  historical regressions: 72. Topic language variants ఒకే splitలో ఉంటాయి.
- Cross entropy + Adam; checkpoint selectionకు test rows ఉపయోగించలేదు.
- ప్రత్యేక calibration splitలో temperature, acceptance threshold.
- Selected hidden size 64; learned parameters 66,120.
- రెండు runs weights/reportలో byte-identical.
- Reused intent diagnostic: 66/80 = 82.5%; historical: 52/72 = 72.22%.
  ఇవి పెరిగిన scores కాదు; generative answer-quality scores అసలు కావు.
- Language raw diagnostic: 80/80; deployed acceptance: 70/80.
- Calibration negative accepted: 7/7; Wilson lower95: 64.57%; negative tool
  gate OFF. Zero observed errors అంటే population perfection కాదు.
- Python/TypeScript probabilities, Unicode features, runtime accepted counts
  testsలో పోల్చబడతాయి.

## నిజమైన చాట్ పరీక్ష

నాలుగు planned cases: English no-advice conversation, Tenglish support,
కొత్త age puzzle, creator/provider-training boundary. Signed-in browser,
1280×1800, private mode, ప్రస్తుత AURA Liteతో ప్రయత్నించాం. మొదటి case HTTP 429:
రోజుకు 50-message allowance అయిపోయింది. Model generation జరగలేదు. మిగిలిన
మూడు cases ప్రారంభించలేదు. No page errors. Usage/subscription/role/security
మార్చలేదు. ఈ evidence UIలో limit enforcement మాత్రమే చూపుతుంది; కొత్త
provider answers నాణ్యత లేదా latest trained artifactతో live fluency చూపదు.

## Research ఆధారాలు, ముఖ్యమైన సరిదిద్దడం

- [Cross-validation, test leakage నివారణ](https://scikit-learn.org/stable/modules/cross_validation.html)
- [Preprocessing consistency, leakage pitfalls](https://scikit-learn.org/stable/common_pitfalls.html)
- [Disjoint model fitting/calibration](https://scikit-learn.org/stable/modules/generated/sklearn.calibration.CalibratedClassifierCV.html)
- [Generative SFT objective](https://huggingface.co/docs/trl/sft_trainer)
- [Preference optimization objective](https://huggingface.co/docs/trl/dpo_trainer)

ఇవి పద్ధతుల documentation; AURAకు certification కాదు. గత assistant చెప్పిన
ప్రతి paper పేరు/2026 reference ఈ టర్న్‌లో నిజమైనదిగా ధృవీకరించబడలేదు;
వాటిపై runtime లేదా training నిర్ణయాలు ఆధారపడలేదు. Fixed temperature లేదా
repetition penalty విలువ ఒక్కటే language/culture/reasoning సమస్యలు పూర్తిగా
తొలగిస్తుందని చెప్పడం సరైంది కాదు. External provider weightsకు SFT/DPO
ఇక్కడ జరగలేదు. అలాంటి training అని classifier workను పిలవడం తప్పు.

## స్థానిక తనిఖీ ఆధారాలు

- చివరి focused suite: 156/156 pass (controller parity, shared review,
  streaming/fallback, maths checks). These are local regressions, not real-model
  fluency tests.
- Python protocol tests: 6/6 pass.
- Changed TypeScript files: scoped ESLint clean after formatting.
- Latest platform check: build OK.
- Final full suite: 955 passed, 2 existing skipped; 113 test files passed.
  Focused checks were rerun after formatting and passed.

## ధృవీకరించిన Telugu-English ML పరిశోధన

- [Word Level Language Identification in English Telugu Code Mixed Data](https://aclanthology.org/Y18-1021/)
- [Corpus Creation and Language Identification in Low-Resource Code-Mixed Telugu-English Text](https://aclanthology.org/2021.ranlp-1.85/): manually annotated Twitter/blog corpora; romanization variability, misspellings; word-level/sentence-level LID evaluation.
- [Bhasha-Abhijnaanam: Native-script and Romanized Language Identification for 22 Indic Languages](https://aclanthology.org/2023.acl-short.71.pdf): native and romanized Indic LID; similar languages and missing data are explicit challenges.

ఈ papers భాషను గుర్తించడం గురించి; fluent generative replies, empathy లేదా
తెలుగు సామెతల factual knowledge నేర్పినట్టు చెప్పడానికి ఆధారం కావు.
Public corpora ఈ టర్న్‌లో download/train చేయలేదు. License, split integrity,
retention, independently annotated qualityను పరిశీలించకుండా కొత్త training
successగా వాటిని లెక్కించలేదు.

## నియంత్రిత పోలిక

Gitలోని పూర్వ reportతో పోల్చితే dataset SHA-256 మారలేదు; raw diagnostic
intent 82.5%, historical intent 72.22% రెండూ మారలేదు. Architecture ఎంపిక
selection loss ఆధారంగా మాత్రమే జరిగింది. ఇది memorized failed prompts
జోడించి score పెంచిన ప్రయోగం కాదు; improved fluency అని ప్రకటించడమూ కాదు.
Current served weights reproduced runతో byte-identical.
