# AURA CPU-trained controller

This is a 49,592-parameter neural classifier, not a generative LLM. It learns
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
5. Select checkpoint on selection data; fit temperature/abstention on a separate calibration split, then evaluate the rounded artifact on test data once.
6. Verify TypeScript probabilities match Python on every held-out row.
7. Apply fixed conservative confidence/margin abstention; report coverage.

## V3 measured results and release decision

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

V3 synthetic evaluation: language 80/80 correct; 70/80 accepted; intent 66/80
correct (82.5%), with only 2/80 passing the conservative confidence/margin gate.
The historical intent regression is 52/72 (72.22%). These are different
benchmarks: do not describe 81.25% to 82.5% as a measured like-for-like gain.
Calibration has 16 correct accepted negatives, but its 95% Wilson lower
precision bound is only 80.64%. **The negative tool gate remains disabled.**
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
- Intent remains advisory; only validation-qualified negatives could skip an optional judge, and that gate is disabled in V2.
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