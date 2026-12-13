# AURA controller V3: training and reply-verification audit

## Scope and truthful boundary

The request is neural decision-making with external-provider generation and
verified/refined replies, not foundation-model pretraining. Implemented a real
CPU classifier update and stronger runtime review. No provider generative weights
were fine-tuned, no SFT/DPO was performed, and this is not independent thinking,
consciousness, a frontier model, or a 100% correctness certificate.

## Training changes and evidence

- 49,592 actual learned parameters; NumPy tanh MLP, two softmax heads, cross-entropy,
  Adam, L2 regularization. Added word bigrams and increased feature/hidden capacity.
- 716 training / 72 checkpoint-selection / 80 calibration / 80 test / 72 historical
  regression inputs. New topics and their language/paraphrase variants stay in one
  split. Previously published tests are explicitly historical, not unseen.
- Checkpoint selection is separate from calibration. Report includes confusion,
  balanced accuracy, accepted coverage, NLL/Brier/ECE and 95% Wilson lower bounds.
- New synthetic test: intent 66/80 = 82.5%; language 80/80, accepted language 70/80.
  Intent conservative acceptance is only 2/80. Historical intent 52/72 = 72.22%.
  V2 81.25% and V3 82.5% use different tests: not a like-for-like improvement claim.
  Report acceptance counts are probability-head metrics; serving also applies
  vocabulary/script/length guards, so real serving coverage can be lower.
- Negative tool gate remains OFF: calibration has 16 correct accepted negatives,
  lower precision bound 80.64%, below the 95% release criterion. Arbitrary test
  phrases were not added to training to force the number upward.
- The run was repeated and weights/report matched byte-for-byte. Python contract
  tests cover topic leakage, normalized duplicates, uncertainty bounds and
  overconfident errors. TypeScript checks exact Python prediction parity.

## Defects found and addressed

1. Arbitrary long reviewer prose previously counted as a corrected answer. Ordinary
   reviews now require a strict verdict/answer JSON envelope; partial, extra-field,
   malformed or empty corrections are unavailable. App review preserves its full
   HTML transport. Exact legacy VERIFIED remains supported, not fuzzy markers.
2. Reviewer approval cannot override known syntax/math failures even if a caller
   forgets to supply the issue list; corrected outputs are checked again.
3. Empty-stream fallback previously lost prepared evidence and skipped review.
   It now receives the prepared messages and execution signal, uses the same Fleet
   tier/task, and shares the same review/fail-closed contract before display.
4. Non-streaming code/math previously skipped streamed checks. Both transports now
   share auraReplyReview; coding remains on the dedicated coding credential.
5. Non-streaming research used a weaker, short-timed web lookup. Both use the same
   two-search evidence workflow and current-date/coverage formatting. Missing
   evidence or review gives explicit uncertainty rather than guessed current data.
6. Draft, completion and critic accumulators now have local output-memory ceilings;
   oversized output is incomplete, never a successful done reply.
7. Optional classification enforces its deadline even if an evaluator ignores its
   signal, bounds output and rejects extra plan keys. Intent still never authorizes
   account changes or external actions.
8. Unknown-vocabulary and truncated inputs do not enforce learned language/intent;
   script-only surface evaluation does not confuse language abstention with a
   confirmed wrong writing system or claim semantic-language certification.
9. Critic corrections preserve bounded prior text turns, without forwarding media
   URLs or privileged system messages as conversation context.

## Limitations and remaining evidence

The dataset is developer-authored and template/topic-based, not human-reviewed,
independently annotated conversational data. Language coverage is mainly English
and Roman Telugu; native scripts retain existing explicit handling. Ambiguous,
multi-intent and out-of-domain inputs can still fail. The neural intent head stays
advisory; external providers perform semantic routing, generation and criticism.
The critic is a model review, not independent proof; retrieval snippets are not
proof of a current fact. No one-off prompt patches, new provider keys, paid
fine-tuning jobs, role/allowance/subscription changes or unrelated workspace
changes were made.

Live verification was attempted as the requester's existing account in private
chat. Lite returned its actual daily-limit rejection; the model picker confirmed
Ultra was not active. No limits or account data were changed to force a pass.
Thus this turn does not certify real-provider revised replies or phone reply
quality. Automatic contracts exercise review, failure, bounds and transport parity.
Final full suite: 932 tests passed, 2 existing tests skipped; 4 Python training
contract tests passed; latest build entry is OK. Changes saved, not published.

## Primary methods consulted

- https://scikit-learn.org/stable/common_pitfalls.html
- https://scikit-learn.org/stable/modules/calibration.html
- https://scikit-learn.org/stable/modules/classification_threshold.html
- https://scikit-learn.org/stable/auto_examples/model_selection/plot_nested_cross_validation_iris.html

These are methodological references, not an endorsement of AURA. This is a NumPy
implementation with separate selection/calibration, not a claim that nested CV
or a semantic transformer has been implemented.