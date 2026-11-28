# AURA Read-Only Technical Audit and Fix Plan

Scope: a code-only review of the repository. Nothing was edited. No runtime tests, security scans, live provider checks or production database queries were run. Severity is listed first, then confidence (C = Confirmed in source, L = Likely, R = Needs runtime verification).

## Not inspected
- Live database policies, grants and data. There is no `supabase/migrations` folder; the SQL lives in `drizzle/migrations/`, and the `published_sites` baseline is missing.
- Hosting or WAF limits, provider accounts, Telegram recipients, backups and retention.
- The bundle size, whether tests currently pass, the Android artifacts as built, and accessibility in a running browser.

## Critical
1. **Anyone can read, write and delete Studio app data** (C). `api/public/appdata.$site.$collection.ts:19-70` uses the service role with no token, owner or role check, plus wildcard CORS. This includes the `payments` collection. Fix: require a Studio app token or owner session and check roles per collection.
2. **Signup marks any email as verified** (C). `api/auth-otp.ts:46-51` calls `createUser({email_confirm:true})`. Admin checks trust email (`admin.functions.ts:4-8`, `requestGuard.server.ts:32-44`), so an unregistered admin email could be taken over. Fix: require OTP proof before confirming, and make admin rely on `user_roles` only.

## High
3. **OTP and password reset** (C), `auth-otp.ts:55-99`: no attempt or send throttling, reset tickets can be reused, accounts can be enumerated, users are scanned up to 20k, and the service-role key is reused as the OTP secret.
4. **MCP SSRF** (C), `mcpClient.server.ts:69-205`: no DNS or IPv6 checks, redirects are followed, and OAuth discovery URLs are not validated.
5. **MCP write approval is client-trusted** (C). `mcp.agent.ts:67-71` runs whenever `confirm` is sent, and `mcp.run.ts` runs any tool. "Read-only" comes from the remote server's own hint.
6. **Razorpay recording** (C), `api/public/pay.$site.ts:29-56`: replays are possible, `b.app` can redirect a payment to another app, the order status and amount are not checked, and the amount comes from the browser.
7. **First signup on a Studio site becomes admin, with a race** (C), `appauth.$site.ts:58-69`.
8. **Chat and agent endpoints have no auth or quota** (C): `jarvis-chat`, `agent-form`, `agent-operator`, `agent-plan`, `desktop-agent`, `chat-title`. The guest limit is only stored in the browser (`index.tsx:132-188`). Direct callers can drain provider quotas.
9. **Incognito still saves memories** (C). `index.tsx:276-280,737,881` `rememberFrom()` → `addMemory()` runs regardless of incognito. Search queries are cached, and prompts can appear in Telegram alerts (`generate-image.ts:310`). So the "nothing saved" promise is false.
10. **Studio preview iframe uses `allow-scripts allow-same-origin`** (C), `AuraCanvas.tsx:502-509`. Generated code can reach the app's storage and session.
11. **The desktop companion is not sandboxed** (C), `public/companion/aura-companion.mjs`. It runs PowerShell as the user, ignores `allowedApps`, checks only lexical paths (junctions can escape), writes files without approval tokens, and the pause control does not stop screenshots. Any `*.lovable.app` origin can auto-pair.
12. **The paid GPU route drops the system prompt, memory, RAG, search, language lock and images** (C), `auraGpuBrain.server.ts:20-34`.
13. **The "help improve model" toggle does nothing** (C), `JarvisDataControls.tsx:46-59`.

## Medium
- Usage limits fail open when the database is down (`usage.server.ts:12-26`).
- The request guard reads the full body before checking its size, and some routes skip it entirely (`auth-otp`, `appauth`, `pay`, `error-report`).
- The error-report endpoint inserts every request with no rate limit (`error-report.ts:15-27`).
- Admin payment review uses separate non-transactional writes instead of `review_payment()` (`admin.functions.ts:68-82`).
- Custom domains are not ownership-verified, and the host cache is unbounded (`server.ts:47-70`).
- Account deletion does not remove files, payments, usage or Studio rows (`account.functions.ts:10-24`).
- Studio sessions never expire, the minimum password is 6 characters, and login has no limiter.
- Streaming and non-streaming answers use different models, redaction and verification. The "verifier" may be the same model, and code fixes are appended after the answer.
- Context handling: array content skips the 32k limit, and the document question can be cut off after the document text (`index.tsx:948-954`).
- Search and RAG text is placed into the system prompt with "trust these". There is no reranker and the threshold is 0.25.
- Non-streaming answers return no sources.
- Fleet streams have no total or idle timeout, and a partial failure is treated as success.
- Image generation can call paid OpenAI `gpt-image-1` first.
- Some admin and MCP failures show up as "all clear" or an empty list (`admin.tsx:26`, `McpApps.tsx:79-145`).
- IntelligentUI casts model JSON to its types without checking the shape.
- `index.tsx` is 3,244 lines, and heavy libraries (jsPDF, JSZip, Recharts) are loaded upfront.
- Android `allowBackup=true`.
- CI builds the app but runs no tests, lint or typecheck, uses unfrozen installs, and desktop releases are unsigned.
- The Telegram token is rewritten in code (`telegram.server.ts:2`).
- Raw error messages from providers and auth reach the client (pay, mcp.run, auth-otp).

## Low / Info
- No canonical links. The admin view at `/` keeps public metadata. The privacy page has no contact address.
- Inputs that only have placeholders, and spreadsheet cells that can't be reached by keyboard.
- `lang="en"` is fixed. The UI is not localized (only replies are). The prompt has conflicting Telugu-script vs Tanglish rules. Memory extraction and news search are English-only.
- `has_role` reveals other users' roles.

## Positives
- Admin server functions check admin on the server.
- MCP tokens are encrypted with AES-GCM. MCP endpoints verify the user and connection ownership.
- `consume_usage` grants are revoked and the increment is atomic. Payment amounts are limited to ₹400/₹800 by database rules.
- Studio passwords use PBKDF2 with salts and hashed tokens.
- RichAnswer iframes do not allow same-origin.
- Electron runs with contextIsolation on and nodeIntegration off.
- Android has cleartext disabled.
- The coding key is kept separate from the chat key, and there is a test for it.
- Export and delete controls are wired up. There is a root error boundary, and every page has its own metadata.
- 8 test files: UI parsing, Telugu detection, fleet key isolation, request guard, cognition, and routing.

## Remediation plan

P0 (this week):
1. Lock down Studio app data (Critical 1).
2. Fix signup verification and make admin role-based (Critical 2).
3. Throttle OTP and make reset tickets single-use (High 3).
4. Stop incognito from saving memories and keep prompts out of alerts (High 9).
5. Remove `allow-same-origin` from the Studio preview (High 10).
6. Make payments idempotent, bind them to the site, and use the server's order amount (High 6).

P1:
- Add per-user and per-IP limits plus auth or a signed guest token on chat and agent routes, and fail closed.
- MCP: validate DNS, redirects and discovery URLs, and store pending approvals on the server.
- Desktop companion: real-path checks, an enforced app allowlist, per-action approval, a pause that covers screenshots, and an exact origin allowlist.
- Make the Studio first admin atomic and owner-only.
- Fix the GPU route so it keeps the system context and images.
- Use `review_payment()` for admin review.
- Make account deletion complete.
- Bounded body reads on every public route.

P2:
- Make streaming and non-streaming consistent, and add stream timeouts.
- Fence untrusted context and return sources on every path.
- Validate IntelligentUI data.
- Split `index.tsx` and lazy-load heavy libraries.
- Run tests and typecheck in CI, freeze installs, and sign releases.
- Turn off Android backup.
- Localize the UI, fix the conflicting Telugu prompt rules, and fix accessibility labels.
- Remove or wire up the "improve model" toggle.

## Executive verdict
AURA is a real, working product that combines third-party AI models. It has no trained model of its own. Its features go well beyond a demo, but its security and privacy guarantees are weaker than what the app promises. The two critical holes (public Studio data and unverified signups) and the false incognito promise should be fixed before any public launch or media push.
