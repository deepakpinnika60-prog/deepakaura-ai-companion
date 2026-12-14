<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->
- Scope MAX styles to .max-workspace so other AURA screens stay unchanged.
- Android APK is built by GitHub Actions (.github/workflows/build-apk.yml) and loads the published site via CAP_SERVER_URL — the SSR build has no static index.html to bundle.

- AURA Lite typed-chat streaming goes through src/lib/auraFleet.server.ts (task classifier + ordered multi-provider failover, OpenAI-compatible endpoints only) — so one provider outage or rate limit never breaks chat; update model IDs there when providers retire them.
- Coding generation and code verification use the dedicated Gemini coding credential exclusively; ordinary chat retains its existing routing so coding cannot consume the chatbot credential.
- AURA Live (phone) streams mic + camera frames over one Gemini Live WebSocket (src/lib/auraLive.ts) using a single-use, setup-locked token from /api/live-token — gives real-time voice, frame sync and native barge-in without exposing the Gemini key.
- Live media transitions use liveMediaSource; opening Live and ending screen sharing stay camera-off so only the camera toggle grants capture consent.
- Live guidance uses silent tools and settled changed-frame events; turn boundaries use provider events, not transcript timers, to avoid prompt-specific behaviour.
- AURA Web Operator (src/routes/api/operator.ts) drives a cloud browser via Browserless BrowserQL over HTTPS with `reconnect` endpoints (src/lib/cloudBrowser.server.ts), falling back to fetch-only reading mode without BROWSERLESS_API_KEY — Workers can't run Chromium, and the phone is never remote-controlled (Play Store safe). Pay/submit/OTP stops live in operatorCore.ts and are enforced server-side, not by the model. Passwords/OTP/card/UPI go through a Browserless liveURL take-over (user drives the same session, no screenshots) and the server only sends the Browserless key to *.browserless.io endpoints — a client-supplied session endpoint could otherwise steal the key. Operator, MAX and routines are gated server-side to AURA Ultra; legacy Flash subscriptions count as Ultra because Flash was retired.
- Web watches are checked by the hourly managed schedule hitting /api/public/cron/operator-watches; alerts are stored on the row and shown as toasts on next app open.
- Every API route that spends paid provider quota must verify the caller with `getRequestUser` (src/lib/requestAuth.server.ts) before any upstream call; signed-out typed chat is limited to a server-counted daily guest allowance (`consumeGuestChat`) — anonymous callers could otherwise drain the owner's keys.
- Web Operator live view: each step streams a screenshot plus the target element's on-screen box and a resumable `checkpoint`; when the client disconnects the server stops planning but leaves the browser open, so mid-task Take control (`grab`) and new instructions (`steer`) resume the same session — Stop must close it explicitly via `close`.
- Web Operator routines (operator_routines) are run by the half-hourly managed schedule at /api/public/cron/operator-routines in read-only research mode (src/lib/operatorRoutine.server.ts) and only for AURA Ultra/admin owners — no one is watching, so nothing irreversible may happen and no cloud-browser slot is used.
- Web Operator planner/composer calls go through src/lib/operatorBrain.server.ts: a per-model ladder over the owner's Gemini + Groq keys that remembers each model's cooldown (Retry-After / retryDelay, up to a day for daily free quotas) — free tiers throttle per model, so whole-provider failover stalled long tasks. Scarce strong models sit last for the planner and first for the composer.
- Long Web Operator tasks survive the cloud-browser time cap: every step captures the cookie jar server-side (never sent to the client), and a dead or ageing session is replaced by a fresh browser with the same cookies (browserRevive) — small Browserless plans end a session ~2 min after it starts.
- Web Operator fills are verified against the page afterwards (unfilledFields) and the composer gets the real form state — custom widgets ignore scripted input, and the answer must never claim a field that is still empty.


- Plugin chat routes exact leading app mentions through the authenticated MCP client; public catalogs identify key-free services, while mutations retain explicit approval to prevent accidental changes.
- GitHub plugin OAuth uses the registered application only for the exact official MCP endpoint, with server-only credentials and PKCE; callback states expire and are consumed once to prevent replay.
- Plugin planning discovers every tool through a compact catalog before loading the selected schema in full; truncating alphabetical schemas hides valid read actions.
- All MCP connection paths share paginated action discovery without alphabetical caps; OAuth completion also refreshes the chat picker so new actions become usable immediately.
- Canva plugin uses its current official registered-app MCP transport, PKCE and server-only Basic token authentication; legacy transport links normalize to the current endpoint and provider credentials/tokens cannot be sent to other hosts.
- Curated public REST data is selected automatically inside signed-in ordinary chat, with fixed URLs and validated inputs; exclude legacy REST connections from Plugins and never forward account tokens or full chat histories to data providers.
- MAX (src/lib/maxEngine.server.ts) advances a task one teammate step per call under a short DB lease; Inngest (/api/public/inngest, signature-verified, isDev false), the open /max page and the 3-minute /api/public/cron/max-tasks schedule all call the same advanceMaxTask — tasks survive closed apps and Worker limits without running a step twice. MAX is research-only (no clicks, forms, payments). Code steps run on a throwaway E2B sandbox per step via plain HTTPS (src/lib/maxComputer.server.ts; SDK-free for Workers, key only sent to api.e2b.app) and save charts/files to the private max-artifacts bucket under the owner's folder; follow-ups store parent_id and the engine re-reads the parent result each step. Consecutive research steps run in parallel (researchBatch), mid-task steering lives in max_tasks.notes (only the API appends; the engine never writes it), attached files must live under the owner's `<uid>/inputs/` folder, and daily/weekly repeats are started by the same 3-minute cron via startDueRepeats (clears the old run's schedule first so it never starts twice).
- MAX app steps (src/lib/maxApps.server.ts) read the owner's connected MCP apps using read-only actions only, and research ranks sources (no ads, one page per site, Wikipedia last) then deep-reads the top pages; Tavily (src/lib/tavily.server.ts, key only to api.tavily.com) is primary search, keyless engines only backup — background tasks must never change the user's accounts, and snippets or throttled free engines gave weak answers. Shared results are public only by an unguessable share_id the owner can revoke (max_.share.$shareId).
- Links people share (MAX share, conversation links, alerts) are built with src/lib/siteUrl.ts on the main domain — preview/hosting addresses must never leak into shared links.
- "Send an email to …" in chat goes through /api/chat-mail with the user's own Gmail connection and may only send to addresses typed in that message — the model must never pick recipients.
- AURA Studio (site builder, published sites) and the phone GUI operator were removed; the Studio tables are left in the database untouched so no user data is lost.
- AURA Vault bridge (src/lib/vault.server.ts) loads keys from AURA_VAULT_URL into process.env via request middleware in src/start.ts; project secrets win, vault only fills missing names — a vault outage must never break working keys.
- Telegram payment callbacks acknowledge alongside lookup, then show Processing alongside payment update and subscription read; show Approved only after subscription save and await all work within the request to avoid false success or lost Worker work.
- Workspace actions use owner RLS to keep user data private.
- Aura* file names only; /api/jarvis-chat path kept (live app/APK call it).
- App builds use APP_BUILDER_DIRECTIVE (src/lib/appBuilder.ts, 24k tokens); apps load https images but connect-src stays 'none' — AI reaches them only via the window.aura bridge → /api/app-ai.
- fleetStream continues finish_reason "length"; Live has googleSearch.
- Chat turns are planned once by auraBrainV2 planTurn (tools: providers may only narrow; self-harm answered deterministically); only rated non-private turns become redacted learning candidates, admin-approved before export — safety and training must not depend on providers.
- Chat prompt context passes through budgetContext (chatFoundations.ts): dedupe + fair-share 48k-char cap — memories/docs/evidence must not crowd out the conversation.
- decideChatActions skips the provider classifier when Brain V2's intent is conversation/identity/code/math without explicit evidence words — the brain is authoritative, providers only narrow.
