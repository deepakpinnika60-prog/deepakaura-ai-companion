# AURA Live — verification and root-cause ledger

## Implemented
- Goal-driven guidance and language auto-detection replace task examples and a fixed transcription language shortlist. Model/voices/auth/Google Search remain intact.
- Camera input remains consent-gated; uploads respect the one-FPS ceiling. Sensor-noise-relative changes trigger guidance only after the scene settles. A two-second freshness heartbeat remains intentionally: static text is still meaningful evidence, but unchanged heartbeats do not trigger repeated guidance.
- Guidance coalesces changed frames, waits while the user speaks or playback/generation is active, permits one pending check, and pauses after a missing response instead of repeatedly spending quota. No forced twenty-minute guidance expiry.
- Transcript boundaries follow server turn events rather than a one-second flush or 1.5-second subtitle guess. Completed text is retained until the next user input or End, preserving late output transcription. Protocol lacks transcript turn IDs, so arbitrarily reordered cross-turn transcription remains a provider limitation.
- Playback buffers at start/underrun, not before every audio chunk. Audio draining is distinct from provider turn completion.
- Token/setup deadlines, bounded exponential recovery, timer cancellation, stream cleanup and terminal quota/config denial handling prevent endless Connecting states and reconnect-after-End.
- Defensive context and provider-event validation handles nulls, malformed arrays, unexpected roles and corrupt events without exceptions. Provider exception logging no longer emits raw upstream exception objects.
- Silent guidance response scheduling is a top-level function-response property, not embedded inside result data.

## Root causes (5 Whys, summarized)
- Repeated guidance: elapsed time was treated as evidence → unchanged images re-triggered inference → model required a new text trigger → no observation revision contract → runtime now tracks changed/checked revisions and one pending response.
- Subtitle splitting: transcription can lag audio → time-based flush guessed boundaries → accumulated text crossed turns → no lifecycle buffer → runtime now uses turn events and flushes completed buffers on next input/End.
- Playback gaps: every chunk added another future buffer → short chunks were postponed → playback scheduling conflated startup buffering and active queueing → contiguous scheduling now preserves the queue.
- Endless reconnect: 1011 was treated as transient → provider quota refusal triggered more token requests → no terminal provider-error category → diagnostic classification now closes immediately on quota/config denial.

## Evidence
- 44 tests across seven Live/audio/media files passed: multilingual transcript cases, long utterances, scene motion, unchanged frames, missing guidance response, consent withdrawal, noise, resampling, short audio chunks, malformed input/events, silent tool envelope, interrupted transport, quota denial and cleanup.
- Signed in as requester using secure session restoration; no password requested.
- Controlled transport browser checks passed at 1068×582 and 390×844: Telugu captions, camera initially off, camera toggle sends frames, camera-off, microphone mute/unmute, End and return to chat. This is runtime/UI evidence, not Gemini response-quality evidence.
- Real /api/live-token returned HTTP 200. Gemini socket closed with 1011 and explicit quota exceeded. Real audio input/output could not be verified. Terminal quota recovery subsequently covered by an automated session test.
- Latest preview build: OK. Reported src/pages/Index.tsx is not a route in this TanStack repository; no React.useNavigate change was fabricated.

## Deliberately retained engineering constraints
16/24-kHz PCM formats, one-FPS video ceiling, echo cancellation, sensitivity/pause settings, capped retries and safety deadlines are documented transport/safety constraints, not prompt-specific patches. They still need real-device calibration; removing every numeric value would not make Live reliable.

## Release gate still blocked
Restore Gemini Live quota, then verify audible multilingual conversations, speech interruptions, real noisy-room mic, visual guidance with arbitrary tasks, screen sharing on actual Android hardware, network-loss/resume, and published-version cleanup. The sandbox cannot certify physical device behaviour, and no code change can restore provider quota. No ChatGPT/Claude parity or bug-free guarantee is claimed. UI appearance and other features were not redesigned.

## Official references
- https://ai.google.dev/api/live?authuser=1 — provider events, automatic language hints and session configuration.
- https://aistudio.google.com/docs/live-api/session-management — compression, session lifetimes and resumption.