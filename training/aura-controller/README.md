# AURA CPU-trained controller

This is a 12,487-parameter neural classifier, not a generative LLM. It learns
language and broad intent from developer-authored synthetic utterances. It does
not think independently like a human, perform SFT/DPO on a provider, or learn
conversation behaviour merely by storing examples.

## Reproduce training

Requires Python 3 and NumPy 2.4.3. Run from the project root:

```sh
OPENBLAS_NUM_THREADS=1 python3 training/aura-controller/train.py
bunx vitest run src/lib/auraController.test.ts src/lib/auraModel.test.ts --maxWorkers=2
```

The fixed-seed CPU run writes `dataset.jsonl`, `report.json` and the frozen
`src/lib/auraController.weights.json`. No external requests, private chats,
provider credentials, GPU or paid training services are used. Python training
never runs inside the published app.

## ML process

1. Separate developer-authored training, validation and test utterances.
2. Validate normalized duplicates across splits; keep test rows out of fitting.
3. Encode normalized character n-grams and word hashes as L2-normalized vectors.
4. Fit a tanh hidden layer and two softmax heads using cross entropy and Adam.
5. Round/export learned parameters, then evaluate the rounded artifact.
6. Verify TypeScript probabilities match Python on every held-out row.
7. Apply fixed conservative confidence/margin abstention; report coverage.

The test set is small and synthetic. Its measured results are not independent
certification or a promise about arbitrary new languages, typos or topics.
The frozen artifact scored 95% language accuracy and 60% intent accuracy on 40
held-out utterances; language accepted 33/40 cases, all correct in this limited
set. Seven abstentions must not be omitted when reporting quality. The complete
regression suite passed 797 tests with two existing skips. A real signed-in
Tenglish chat completed, but its unnecessary search, picture and awkward wording
show that conversation quality is **not** certified by controller training.
Do not tune the same release against this held-out set; collect new independent
training/review data and create a fresh benchmark for subsequent versions.

## Runtime boundaries

- Learned Roman Telugu detection replaces the previous word/suffix lists in
  `auraModel`, `replyLanguage` and `teluguDetect`.
- Native scripts and explicit user language requests retain direct handling.
- Uncertain classifications do not force a language-specific provider.
- The language preference allows code-mixing instead of an ENTIRE-reply lock.
- The intent head is shadow-only: **60% held-out accuracy is not release-ready**.
  It never starts tools, chooses coding credentials or authorizes actions.
- External providers still generate, reason about and phrase the actual reply.
  Existing auth, approval, memory, verification and failover remain intact.

## Not completed by this training

Generative conversation fine-tuning, empathy, factual verification, long-term
memory reconciliation and human-like independent cognition are not trained
weights in this classifier. Learned response refinement would require a suitable
generative model and an actual fine-tuning service or CPU-feasible language model,
plus reviewed data and held-out quality evaluations. Do not call this controller
a complete ChatGPT replacement or prompt-based examples real weight training.