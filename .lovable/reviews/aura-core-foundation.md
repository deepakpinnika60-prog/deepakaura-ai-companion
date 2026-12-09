# AURA core foundation: architecture and evidence

## Correcting earlier technical claims

AURA is an application using externally hosted models, not a newly trained frontier neural network. Application routing is not token-level Mixture of Experts, repeated API drafts are not speculative decoding, prompt self-review is not GRPO training, and text summaries are not latent attention/KV compression. Low temperature does not guarantee correct facts. Telugu-to-English translation does not change a hosted model's tokenizer and can lose meaning. No change here establishes better-than-ChatGPT/Gemini/Claude/Perplexity performance, zero hallucinations, zero latency, or a percentage cost saving.

## Research used

- [Anthropic: Building effective agents](https://www.anthropic.com/research/building-effective-agents): start with the simplest measurable workflow; additional agent passes trade latency and cost for possible quality improvements.
- [Anthropic: Demystifying evals for AI agents](https://www.anthropic.com/research/demystifying-evals-for-ai-agents): evaluate trajectories, actual resulting state, repeated trials and regressions, not just a persuasive final answer.
- [Hugging Face: Mixture of Experts in Transformers](https://huggingface.co/blog/moe-transformers): expert networks operate inside learned model layers, not as an application choosing among provider APIs.
- [Hugging Face: Assisted decoding](https://huggingface.co/docs/transformers/assisted_decoding): draft-token verification requires access to target-model inference, which ordinary chat API orchestration does not provide.
- [Hugging Face: Generation configuration](https://huggingface.co/docs/transformers/main_classes/text_generation): decoding choices must match the actual inference engine; changing temperature is not model training or a proof of factuality.

## Ordered architecture, largest to smallest

| Layer | Core concepts | Where they belong | AURA disposition |
|---|---|---|---|
| 1. Objectives and measurement | Statistical learning, generalization, uncertainty, data distribution, train/validation/test separation, contamination prevention, calibration, task metrics, human evaluation | Offline evaluation and experiment system | Protocol regressions shipped; multilingual answer-quality benchmark and independent graders still needed |
| 2. Data foundations | Consent/licensing, collection, deduplication, quality filtering, tokenization, multilingual balance, augmentation, labeling, dataset/version lineage | Secure offline data pipeline | Requires an owner-approved dataset; do not silently train on private chats |
| 3. Neural architecture | Linear algebra, probability, optimization, backpropagation, embeddings, MLP/CNN/RNN, transformers, normalization, residuals, self/cross attention, RoPE, GQA/MLA, MoE, state-space models | Model architecture/training service | Hosted providers control these layers; application routing does not modify them |
| 4. Training and alignment | Self-supervised pretraining, SFT, LoRA/QLoRA, distillation, reward models, preference learning, DPO/PPO/GRPO, safety alignment | Separate GPU training environment | Blocked on licensed data, compute/budget and training objective; no automatic deployment |
| 5. Multimodal modeling | Contrastive learning, vision encoders, audio codecs, neural VAD, speech recognition, speech synthesis, temporal alignment | Hosted multimodal model or separate GPU/audio service | Existing Live/STT/TTS preserved; real Live quota and physical audio tests remain release gates |
| 6. Model serving | Quantization, KV caching, paged attention, continuous batching, speculative decoding, tensor/pipeline parallelism, autoscaling | GPU inference host, not the application edge runtime | Existing providers supply serving; new GPU hosting requires configuration and deployment |
| 7. Retrieval and memory | Dense/sparse retrieval, RRF, cross-encoder reranking, document provenance, episodic/semantic memory, retention and deletion | Owner-scoped retrieval service and database | Existing Gemini embeddings + lexical retrieval + fusion retained; not mislabeled neural reranking |
| 8. Inference orchestration | Typed input/output contracts, capability routing, model-scoped cooldowns, bounded continuation, cancellation, streaming lifecycle | `auraInference.ts` + `auraFleet.server.ts` | Implemented input validation and incremental SSE contracts; provider/models/credential separation retained |
| 9. Agent workflows | Explicit state transitions, bounded planner/executor/verifier, tool permissions, checkpointing, idempotency and replay protection | Existing chat/MAX/operator systems, with durable state where necessary | Existing bounded chat research/code checks retained; universal durable runtime remains unfinished |
| 10. User-facing correctness | Evidence-backed answers, native language, uncertainty, artifact execution, real persistence, refusal handling | Chat rendering and runtime | Refusal cannot trigger provider bypass; partial/truncated output cannot silently become completed output |
| 11. Operations and release | Privacy-safe telemetry, fault injection, CI regressions, quality/cost/latency baselines, canary releases, rollback | Existing admin health/bug detector and test pipeline | Attempt timing corrected; verification ledger below distinguishes tests from production evidence |

## Concrete defects addressed in this foundation increment

1. Existing stream parsing discarded malformed/error events and the final unterminated data line. New parser handles SSE framing, arbitrary byte boundaries, UTF-8, CRLF/CR/LF, multiline data and EOF dispatch with bounded event memory.
2. Clean TCP/HTTP EOF without a finish marker was incorrectly treated as successful completion. It now fails or resumes from the exact emitted prefix through the existing ladder.
3. Exhausting three token-limited continuations or receiving a failed continuation could be labeled success. These paths now preserve partial output and signal incomplete status; maximum continuation count is retained.
4. Provider refusal/content-filter frames could be mistaken for empty output and sent to another provider. Refusal is terminal, not a quality-repair or fallback opportunity.
5. Ordinary stream and parallel research used different cooldown keys. They now share the same tier/provider/model/credential namespace.
6. Blank/malformed inputs and invalid token budgets could reach provider inference. They are rejected before spending quota; multilingual text and compatible image input remain supported.
7. Failed attempts recorded zero elapsed time. They now retain actual elapsed/first-output timing without logging message content.
8. A zero-valued interruption timestamp marked the first silent voice recording as speech during its first second. Absence is now explicit (`null`), consumed once, and future/expired timestamps are rejected; existing real-interruption timing is preserved.
9. Actual signed-in chat showed original Tenglish composition and explicit 'without pictures' requests starting irrelevant illustration/research work. Shared output policy now excludes media variants and original text composition before optional retrieval, while fresh factual requests still search and coding stays on the coder.

## Verification ledger

- Final complete Vitest suite: 597 passed, 2 existing workspace-access tests skipped across 88 files, including NDJSON terminal refusal/interruption checks. The skipped access tests are not verified by this run.
- Signed-in real chat through the actual composer and `/api/jarvis-chat`: English explanation HTTP 200/done in 3,921 ms; original Tenglish encouragement HTTP 200/done in 2,316 ms. Both used the existing Gemini models, with no retrieved pictures, sources or stream errors. These are single-request total times, not TTFT or a general latency guarantee.
- Before the output-policy correction, the same asks took 10,008/8,831 ms and included irrelevant pictures and sources. This is a diagnostic comparison, not a controlled performance benchmark.
- Reload returned to the normal new-chat view; selecting the saved 'Metal Expansion Explained' sidebar entry restored both turns. The earlier attempt to expect automatic reopening after reload was a test-assumption failure, not a demonstrated persistence defect.
- Mobile 390×844: saved conversation and composer visible, no horizontal document overflow. Desktop conversation and mobile screenshots inspected. No browser page errors in the successful flow.
- Preview build log reported OK after source changes. The reported `utils.ts` ComponentProps/useNavigate error does not match this repository: that file is only the existing class-name helper and was not modified.

A test using controlled provider responses certifies orchestration only, not a model's intelligence. A successful real reply certifies that specific flow only, not every domain/language or the full product.

Remaining global release gates: actual Live audio on working provider quota; physical mic/camera/noise/network checks; Meetings mixed-language captions; dedicated-coder live generation across unrelated apps/games; multilingual factual answer-quality evaluation against an independent held-out set; durable universal task runtime; any owned-model training or GPU serving. Do not report these as completed.