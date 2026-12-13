# AURA training and chat verification

## What was actually trained

CPU NumPy MLP, hashed word/character features, tanh, two softmax heads,
cross-entropy and Adam: 12,512 learned parameters. 356 newly extended synthetic
training inputs, 32 validation inputs, 32 new evaluation inputs and 40 historical
V1 regression inputs. The new examples include creator/provider boundaries,
conversation/support, explanation versus execution, and evidence requests.
No private user chats were used. No examples were inserted into live prompts.
Checkpoint, temperature and language abstention were selected on validation,
not the test set. Reproduction produced byte-identical weights and report.

New synthetic test: language 32/32, accepted 30/32; broad intent 26/32 (81.25%).
V1 regression intent: 26/40 (65%). Validation high-confidence negative coverage
was only six cases, below the predeclared eight-case rollout minimum, so the
negative tool gate remains disabled. These figures are not conversational
quality, independent multilingual certification, or frontier-model parity.

## Runtime fixes verified

- Optional provider judgment failures now withhold research/photos, including
  emotional questions containing today/ivala/compare; no heuristic escalation.
- Numbered web citations and source cards removed from ordinary chat. Evidence
  remains available internally; executable code, mathematical notation,
  ordinary links and document references are preserved.
- Chunk-boundary tests cover citation formatting. Buffered partial text is
  retained on provider failures, without a false done event.
- HTML/SVG examples no longer disappear when inline previews are disabled.
- Research answers receive an evidence review before display; unavailable
  review yields honest uncertainty instead of a guessed current fact.
- Non-streaming text shares Fleet task classification and Lite/Ultra credentials
  with streaming; actual image input retains the existing vision transport.

## Real-browser evidence

Signed-in browser, 1280x1800 and 390x844. Real English/Tenglish identity and
provider-boundary answers, Saffron conversation continuity, saved-chat restore,
research without pictures/citation cards, and non-streaming math completed.
No page errors. Research initially returned an old 2024 Python release as current;
after adding evidence review, the repeated reply used 2026-dated releases.
Those release values were not independently certified and are not business facts.

Live naturalness is not uniformly excellent: a request for conversation without
advice still received unsolicited rest/tea suggestions from a provider, and a
happy Tenglish answer loosely implied feelings. The small classifier cannot
train away those generative behaviors. Later English listening response was
"I'm here. Take your time." Telugu creator boundary and Tenglish continuity
passed. Do not call this complete human-like training.

## Explicit limits

This is not next-token LLM pretraining, conversational SFT, DPO, consciousness,
or a complete ChatGPT replacement. External pretrained models still generate
answers and use compact runtime instructions. Removing consent/safety/context
instructions or renaming them training would be dishonest.

Final full suite: 853 passed, 2 existing skipped; fresh build OK. Scoped lint on
changed core helpers passes with the repository-wide formatting rule disabled;
full repository lint was cancelled and is not a pass. Publishing was not done.

## Primary sources used in the independent research audit

- https://scikit-learn.org/stable/modules/calibration.html
- https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.StratifiedGroupKFold.html
- https://scikit-learn.org/stable/auto_examples/linear_model/plot_sparse_logistic_regression_20newsgroups.html
- https://huggingface.co/docs/transformers/tasks/language_modeling
