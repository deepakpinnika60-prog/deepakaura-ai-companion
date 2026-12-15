# Offline evaluation
- auraAnswerBenchmark.ts reads recorded answers only and is never imported by app routes, preventing accidental provider spending.
- Report exact/format checks separately from semantic proxies and human-reviewed outcomes; fixture passes are not model-quality certification.
- auraServedAnswers.ts is the only runner that calls the live chat route; it spends provider quota, needs the owner's go-ahead per run, and its automatic checks are proxies until a person reviews the recorded answers.
