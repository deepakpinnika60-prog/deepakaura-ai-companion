# AURA Live verification and release gates

## Implemented foundations
- Tier-selected primary key, shared backup, then remaining non-coding key. Duplicate values are tried once. API keys remain server-only; no redirects to third-party hosts.
- Token failures and socket quota failures both use bounded recovery. A generic 1011 is not classified as quota without a provider diagnostic.
- Reconnects use signed, owner-bound, 30-minute receipts with an atomic database revision. Replayed receipts and unverified client handles are rejected; session recovery does not consume another daily Live allowance.
- Free users retain five new sessions per day. Access is determined from authenticated role/subscription/plan records, not a client tier.
- Audio-only Voice Chat is a real independent STT → ordinary chat → TTS flow using existing integrations. It is opt-in, does not receive camera/screen frames, preserves transcripts in chat and supports mute/interruption/End. Browser speech is the last audio fallback, not a claim of equivalent voice quality.
- Terminal Live errors stop microphone, camera and screen capture. Malformed PCM is ignored; outbound congestion drops stale frames instead of unbounded buffering.
- Speech transcription no longer contains a list of sample Telugu/Tanglish phrases; silence never becomes a fabricated fallback answer.

## Verification
- 65 tests passed across audio, signal, session lifecycle, untrusted context, recovery credentials/receipts, media consent, free limits and multilingual fallback.
- Authenticated phone-width browser test used a prerecorded spoken question about weather versus climate. All three real Gemini sockets closed with 1011 quota exhaustion even though tokens returned 200. No Gemini audio was received.
- The same screen switched to independent Voice Chat; real speech was transcribed and the ordinary chat response was displayed on phone (360×620) and desktop (1280×1800). TTS returned HTTP 200; media playback advanced, with non-silent 26.28s and 23.41s audio confirmed by waveform volume analysis. Physical speaker quality remains unverified.
- Phone/desktop fallback checks confirmed microphone mute, camera/screen controls disabled, no video permission request, and all captured tracks ended after End. Long phone captions scroll from their beginning rather than clipping above the header.
- A fabricated handle returned 409. A receipt worked once; replay returned 409. Four more new sessions returned 200; the sixth new session returned 429 with the English five-session message. Recovery did not consume those four remaining sessions.
- End closed the screen. No browser runtime errors were observed in that flow.

## Engineering principles, without percentages
1. Single-Prompt Trap: runtime rules use transport, session and audio contracts, not example questions. Multilingual cases probe those contracts.
2. Evals-driven development: deterministic regressions cover failure classes; actual authenticated requests check the allowance and replay rules. Prerecorded audio complements, but does not replace, real-device testing.
3. First principles: PCM rates, queue sizes, recording/request budgets and session expiry have explicit resource/transport purposes. Tunable VAD/playback thresholds are still heuristics and need measurement on devices.
4. Five Whys: a token's HTTP 200 was mistaken for a functioning session; quota enforcement happens at socket setup; the old recovery exited instead of switching keys; a second key can share project/model quota; an independent audio path is required when all live keys fail. Provider quotas cannot be fixed by app code.
5. Automated red-teaming: malformed inputs/audio, credential duplication, auth failures, wrong owners, receipt tampering/expiry/replay, silence, late replies, cancellation and bounded retries have regression coverage. This is not exhaustive security certification.
6. Graceful degradation: try non-coding credentials within a finite budget, release capture on terminal errors, offer independent audio-only voice, then regular chat. Voice Chat has different latency and no live vision.

## Open release gates
- Real Gemini Live conversation, native barge-in, vision and session resumption remain blocked by actual provider quota on all three credentials. Token minting alone does not satisfy this gate.
- Physical Android/iOS microphone, speaker/echo, noisy/quiet rooms, soft speech, Bluetooth, backgrounding and real Wi-Fi/mobile transitions cannot be certified in a headless browser.
- Publishing and physical APK verification are not part of this change. No 100% bug-free or frontier-product parity claim is made.