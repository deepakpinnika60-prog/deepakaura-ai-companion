# AURA CPU-trained controller

This is a 66,120-parameter neural classifier, not a generative LLM. It learns
language and broad intent from developer-authored synthetic utterances. It does
not think independently like a human, perform SFT/DPO on a provider, or learn
conversation behaviour merely by storing examples.

## Reproduce training

Requires Python 3 and NumPy 2.4.3. Run from the project root:

```sh
OPENBLAS_NUM_THREADS=1 python3 training/aura-controller/train.py
bunx vitest run src/lib/auraController.test.ts src/lib/auraModel.test.ts --maxWorkers=2
```

The fixed-seed CPU run (optionally `--output-dir /tmp/aura-reproduction`) writes `dataset.jsonl`, `report.json` and the frozen
`src/lib/auraController.weights.json`. No external requests, private chats,
provider credentials, GPU or paid training services are used. Python training
never runs inside the published app.

## ML process

1. Separate developer-authored training, validation and test utterances.
2. Validate normalized duplicates across splits; keep test rows out of fitting.
3. Encode normalized character n-grams, words and adjacent word bigrams as L2-normalized vectors; bigrams preserve local action/subject order without memorized intent regexes.
4. Fit a tanh hidden layer and two softmax heads using cross entropy and Adam.
5. Compare the predeclared 32/48/64-unit architectures using only selection loss. Fit temperature/abstention on a separate calibration split. Report the rounded artifact on diagnostic data without tuning to those results; previously inspected tests are not fresh confirmation.
6. Verify TypeScript probabilities match Python on every held-out row.
7. Apply fixed conservative confidence/margin abstention; report coverage.

## V4 measured results and release decision

716 training inputs; 72 checkpoint-selection inputs; 80 calibration inputs;
80 new synthetic evaluation inputs; 72 V1/V2 historical regression inputs.
English/Roman-Telugu variants and all paraphrases of a topic share one split.
The new curriculum includes identity,
creator/provider boundaries, support without checklists, explanation versus
execution and emotional requests that genuinely need current evidence.

The optimizer sees training inputs only. Selection picks the checkpoint;
calibration picks softmax temperature and language threshold from a fixed grid.
The benchmark is developer-authored, not an independent certificate. Scenario
families are authored separately, but this is not a large grouped multilingual
corpus or a generalization guarantee. Never tune examples to a failed test.

V4 reused synthetic diagnostic evaluation: language 80/80 correct; 70/80 accepted; intent 66/80
correct (82.5%), with only 2/80 passing the conservative confidence/margin gate.
The historical intent regression is 52/72 (72.22%). These are different
benchmarks: do not describe 81.25% to 82.5% as a measured like-for-like gain.
After applying the actual serving support and negative-word-coverage gates,
calibration has 7 accepted negatives; its 95% Wilson lower precision bound is
64.57%. This is an acceptance-measurement change, not evidence of a decline in
raw classifier accuracy. **The negative tool gate remains disabled.**
Zero observed errors are not a population guarantee. Topic/template variants
are correlated, so even the Wilson bound is a rollout safeguard, not independent
certification. The report includes confusion matrices, balanced accuracy,
coverage, NLL, Brier score and calibration error; training-majority proportions
are trivial baselines, not semantic-model comparisons.

Run protocol tests with `python3 -m unittest discover -s training/aura-controller -p 'test_training.py'`.
Unknown words, native scripts, empty input and over-length text abstain in serving.
The synthetic topic-based test does not measure free-form conversation quality.

## Primary methodological references

- [Temperature calibration and held-out fitting](https://scikit-learn.org/stable/modules/calibration.html)
- [Group-separated evaluation](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.StratifiedGroupKFold.html)
- [CPU sparse text classification baseline](https://scikit-learn.org/stable/auto_examples/linear_model/plot_sparse_logistic_regression_20newsgroups.html)
- [Generative fine-tuning is a different objective](https://huggingface.co/docs/transformers/tasks/language_modeling)

These sources describe methods; they do not certify AURA. This implementation
is a NumPy MLP, not the scikit-learn estimator, nor next-token language training.

## Runtime boundaries

- Learned Roman Telugu detection replaces the previous word/suffix lists in
  `auraModel`, `replyLanguage` and `teluguDetect`.
- Native scripts and explicit user language requests retain direct handling.
- Uncertain classifications do not force a language-specific provider.
- The language preference allows code-mixing instead of an ENTIRE-reply lock.
- Intent remains advisory; only validation-qualified negatives could skip an optional judge, and that gate is disabled in V4.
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
## V4 protocol corrections

- Architecture selection is confined to selection data; the selected 64-unit
  model has 66,120 learned parameters. The intent score is still 66/80, not a
  demonstrated answer-quality improvement. Historical intent is still 52/72.
- Accepted counts apply the same vocabulary, length, Latin-script and word
  support checks as TypeScript serving; raw probability metrics remain separate.
- Unicode character features slice UTF-16 code units in both implementations;
  six cross-runtime feature probes cover astral letters, compatibility forms,
  combining marks, emoji, native script and input boundaries.
- Two independent fixed-seed runs produced byte-identical weights and reports.
- The negative gate stays OFF. No account actions or live provider permissions
  were granted by classifier probabilities.
- No prompt directives or memorized question-answer overrides were added.
- Generation-level failures (local culture, fluent Telugu, empathy, factual
  grounding, ambiguous riddles, memory and repetition) need their own reviewed
  answer benchmark. This classifier cannot fix those by learning intent labels.

Methodology: [disjoint fitting and evaluation](https://scikit-learn.org/stable/common_pitfalls.html),
[held-out architecture selection](https://scikit-learn.org/stable/modules/cross_validation.html),
and [calibration](https://scikit-learn.org/stable/modules/generated/sklearn.calibration.CalibratedClassifierCV.html).
Generative [SFT](https://huggingface.co/docs/trl/sft_trainer) and
[DPO](https://huggingface.co/docs/trl/dpo_trainer) optimize a language model,
not this controller's language/intent labels. These documents describe methods,
not an AURA certification or an authorization to incur hosted training charges.

## V5 (promoted)

Added 240 train + 60 calibration rows (curriculum_v5.py: informal, misspelled,
short, Tanglish, Hindi/Spanish/French). Fresh 520-row Benchmark 1
(benchmark_controller.py, never fitted/selected/calibrated; leakage-checked by
train.py). Same fresh benchmark, V4 -> V5: intent 65.9% -> 77.6%, macro-F1
.658 -> .777, served coverage 16.3% -> 29.8%, accepted accuracy 97.5% -> 97.9%,
language 91.7% -> 94.0%. Disclosed regressions: reused V4 test split
82.5% -> 70.0%; ambiguous abstention 26/30 -> 23/30. Negative gate still off.
Benchmark 2 (answer quality, 662 cases) lives in src/lib/answerBenchmark/ and
needs an explicitly authorized live run; rubric-assisted categories need human review.
Score any artifact: `python3 training/aura-controller/benchmark.py <weights.json>`.


## Offline answer evaluation and reproducibility evidence

Benchmark 2 contains exactly 662 cases, with unique normalized prompt/context/history
pairs. Variants share templates and are correlated, not 662 independent trials.
Age cases use physically possible positive ages without silently clamping an
impossible younger cousin. Keyword checks (identity, kinship, memory) are
rubric-assisted; numeric prose remains a proxy requiring semantic review. Empty
answers fail, errors remain visible, and summaries never blend categories.
Citation cases explicitly request source URLs and test format only; ordinary
chat still keeps retrieved evidence internal. Fixture self-checks are not model
quality measurements. No live answer scores were obtained in this audit.

Network-free runner (JSONL answer records contain `id` and `reply`):

```sh
bun benchmarks/auraAnswerBenchmark.ts --manifest > /tmp/aura-answer-cases.jsonl
bun benchmarks/auraAnswerBenchmark.ts --answers=/tmp/recorded-answers.jsonl > /tmp/aura-answer-report.json
```

On 2026-12-15, two isolated runs with NumPy 2.4.3 and
`OPENBLAS_NUM_THREADS=1` produced identical artifacts **to each other**, but
not to the frozen V5 artifact. The dataset bytes/hash matched; the 64-unit
checkpoint changed from epoch 681 to 683. The saved artifact hash matches its
report, and its weights were deliberately preserved. Cross-environment
byte-identical reproduction of the released artifact is therefore NOT verified;
the older blanket reproducibility claim above is superseded by this evidence.
No candidate was promoted and no confidence threshold was changed.
