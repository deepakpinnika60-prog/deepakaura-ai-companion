# AURA CPU-trained controller

This is a 12,512-parameter neural classifier, not a generative LLM. It learns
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
3. Encode normalized character n-grams and word hashes as L2-normalized vectors.
4. Fit a tanh hidden layer and two softmax heads using cross entropy and Adam.
5. Select checkpoint and temperature/abstention with validation only, then evaluate the rounded artifact.
6. Verify TypeScript probabilities match Python on every held-out row.
7. Apply fixed conservative confidence/margin abstention; report coverage.

## V2 measured results and release decision

356 training inputs; 32 validation inputs; 32 new synthetic evaluation inputs;
40 V1 historical regression inputs. The new curriculum includes identity,
creator/provider boundaries, support without checklists, explanation versus
execution and emotional requests that genuinely need current evidence.

The optimizer sees training inputs only. Validation selects the checkpoint,
softmax temperature and language abstention threshold from a fixed grid.
The benchmark is developer-authored, not an independent certificate. Scenario
families are authored separately, but this is not a large grouped multilingual
corpus or a generalization guarantee. Never tune examples to a failed test.

V2 synthetic evaluation: language 32/32 correct; 30/32 accepted; intent 26/32
correct (81.25%). V1 intent regression remains 26/40 (65%), so intent is not
reliable enough to replace the provider judge. Of the fixed high-confidence
negative decisions, validation accepted only 6, below the predeclared 8-case
minimum. **The negative tool gate is therefore disabled.** Do not lower that
minimum to manufacture a passing release. Language preferences alone are live.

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