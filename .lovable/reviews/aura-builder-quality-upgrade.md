# AURA app-builder quality upgrade — verified scope

## Research basis
- [Anthropic: Building effective agents](https://www.anthropic.com/research/building-effective-agents): task-specific contracts, environmental feedback and bounded repair rather than generic prompt patches.
- [Anthropic: Demystifying evals for AI agents](https://www.anthropic.com/research/demystifying-evals-for-ai-agents): concrete expected outcomes, multi-step state changes and persistent evaluation coverage.
- These are publicly documented engineering patterns, not access to Claude/ChatGPT's private implementation or model training.

## Implemented
- Domain-specific design and engineering guidance without replacing AURA's own screens, credentials, MAX, or existing APIs.
- JSON planner output with exact schema, concrete expected results, stable selectors, invalid-input/reset and reload scenarios. One schema-feedback retry; malformed plans never get saved.
- Original acceptance scenarios travel with NDJSON and cannot be weakened by a repair response.
- Isolated 360px/1280px checks: actual form/keyboard/pointer actions, visible text/value/count assertions, device storage and simulated cloud-record assertions. Each scenario has fresh disposable data; reload reuses its own data. Offline cases simulate service failures without provider quota.
- Failed behavior triggers one bounded app repair before save. Revisions also start with the existing device snapshot without modifying it during checks.
- Fixed a real shared bug: sandboxed forms previously could not dispatch submit handlers. Runners and previews now allow local form events; CSP still forbids form submissions, external requests and parent/session access.
- Dedicated coding credentials remain exclusive. JSON mode is opt-in and does not affect ordinary chat.

## Evidence (2026-12-06)
- Signed-in real library-loan request: rejected invalid AI plans; after JSON/schema improvements the coding service returned HTTP 429 and fallback models returned HTTP 404. No generated app was manually repaired or saved as a successful result.
- Controlled provider output (not live AI generation): injected a deliberately wrong saved-result label, observed workflow failure on phone/desktop, observed a second request and a corrected result passing the original tests.
- Same controlled app then saved through the real authenticated app-save flow. Real private cloud write was read back through the UI after reload. Mobile and desktop layouts rendered; fixture styling is not a quality demonstration of generated AI design.
- Test cloud record deleted and library confirmed empty afterwards.
- Latest preview build passed. Focused tests cover schema, immutable repair tests, coding credentials, app storage, auth and cloud ownership.

## Not established
- No guarantee that arbitrary prompts or all games pass; synthetic pointer/keyboard events do not replace trusted hardware gestures or complete gameplay tests.
- No model training/fine-tuning, private competitor technique replication, industry leadership, or zero-defect certification.
- Existing cloud-backed apps use AURA auth and private record APIs. Arbitrary per-app server code, separate team authentication/roles, payments, independent deployment and full repository generation are not implemented by this upgrade.
- Universal task/runtime architecture in the existing roadmap remains separate unfinished work; it was not silently claimed complete.
- Live unrelated app/game output quality remains blocked by coding-provider quota/model availability. No deployment performed.