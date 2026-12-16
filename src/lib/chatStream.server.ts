/**
 * Token streaming for typed chat. Streams from OpenRouter (OpenAI-compatible
 * SSE) and re-emits NDJSON events to the browser:
 *   {"type":"sources","sources":[...]}  {"type":"delta","text":"..."}
 *   {"type":"done"}  {"type":"error","error":"..."}
 * If streaming is unavailable, `fallback()` produces the full reply once.
 */
import type { ChatMessage } from "@/lib/omniroute/router.server";
import type { SearchResult } from "@/lib/websearch.server";
import { needsPanel, suggestedFollowups } from "@/lib/chatQuality";
import { wantsLivePage, needsAnswerReview, CANVAS_DIRECTIVE } from "@/lib/chatIntent";
import { missingPictureMarkdown, stripConceptAnchor } from "@/lib/heroPictures";
import { budgetContext } from "./chatFoundations";
import { withAbort } from "./auraAsync";
import { cleanAnswerCitations, createAnswerFormatter } from "./auraAnswerFormat";
import { reviewAuraReply } from "./auraReplyReview.server";
import { answerCharacterLimit, appendAnswer } from "./auraOutputBudget";
import { createScriptGuard, driftAllowance, stripScriptDrift } from "./scriptDrift";
import { languageGated } from "./streamLanguageGate";
import { languageIsNegotiated } from "./replyChecks";
import type { ReasoningPlan } from "./auraReasoning";
export { wantsLivePage } from "@/lib/chatIntent";

export function streamChatResponse(opts: {
  messages: ChatMessage[];
  context?: string[];
  sources: SearchResult[];
  maxTokens: number;
  signal: AbortSignal;
  fallback: (messages: ChatMessage[], signal: AbortSignal) => Promise<string>;
  tier?: "lite" | "ultra";
  thinking?: boolean;
  deadlineMs?: number;
  appBuild?: boolean;
  /** Tests fixed by an earlier plan of the same app (repair round): planning is skipped and these stay in force. */
  appTests?: import("./appEvaluation").AppTestSuiteType;
  pictureSubject?: string;
  reviewEvidence?: boolean;
  /** AURA Brain V2 decision: the provider task chosen centrally for this turn. */
  task?: import("./auraFleet.server").Task;
  brain?: Record<string, unknown>;
  /** Adaptive reasoning budget from the turn plan: effort, buffering, review and escalation. */
  reasoning?: ReasoningPlan;
  /** What the turn plan understood about this message inside the conversation. */
  turn?: { correction?: boolean; expectedLanguage?: string; anchor?: string };
  prepare?: (send: (event: unknown) => void, signal: AbortSignal) => Promise<{ context: string; sources?: SearchResult[]; reply?: string }>;
}): Response {
  const enc = new TextEncoder();
  const cancel = new AbortController();
  const signal = AbortSignal.any([opts.signal, cancel.signal, AbortSignal.timeout(opts.appBuild ? 330_000 : opts.thinking || (opts.reasoning?.level ?? 0) >= 4 ? 180_000 : 120_000)]);
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (o: unknown) => { signal.throwIfAborted(); controller.enqueue(enc.encode(JSON.stringify(o) + "\n")); };

      let emitted = false;
      let flushPending: (() => string) | undefined;
      try {
        if (opts.brain) send({ type: "brain", ...opts.brain });
        if (opts.sources.length) send({ type: "sources", sources: opts.sources });
        send({ type: "status", text: opts.thinking ? "Deep reasoning…" : "Thinking…" });
        // Retrieval starts immediately while the model's local instructions load.
        // No speculative model call, extra search or cross-request promise cache.
        const [prepared, shieldModule, fleetModule, personaModule] = await withAbort(Promise.all([
          opts.prepare?.(send, signal),
          import("@/lib/auraShield.server"),
          import("@/lib/auraFleet.server"),
          import("@/lib/bujjiCore.server"),
        ]), signal);
        if (prepared?.reply) { send({ type: "delta", text: prepared.reply }); send({ type: "done" }); return; }
        if (prepared?.sources?.length) send({ type: "sources", sources: prepared.sources });
        const sourceCount = (prepared?.sources ?? opts.sources).length;
        const { wikiPictures, usablePicture } = await import("@/lib/wikiPictures.server");
        const askUser = [...opts.messages].reverse().find(m => m.role === "user");
        const askText = typeof askUser?.content === "string" ? askUser.content : "";
        const scraped = (prepared?.sources ?? opts.sources).flatMap(source => source.pictures ?? []).filter(usablePicture);
        // Wikipedia lead photos first (relevant, keyless, permission-gated); scraped ones only fill gaps.
        const visual = Boolean(askText) && Boolean(opts.pictureSubject) && !((await import("./auraRequestPolicy")).excludesAnswerPictures(askText));
        const { conceptPictures } = await import("@/lib/conceptPictures.server");
        const planVisuals = async (system: string, user: string) => {
          let out = "";
          for await (const t of fleetModule.fleetStream({ messages: [{ role: "system", content: system }, { role: "user", content: user }], maxTokens: 220, signal, task: "general", tier: opts.tier })) out += t;
          return out;
        };
        // Concept pictures (hero + section diagrams + list cards) are searched per sub-topic, in parallel with the gallery.
        const [concept, wiki] = visual ? await Promise.all([conceptPictures(opts.pictureSubject ?? askText, planVisuals, signal).catch(() => []), wikiPictures(opts.pictureSubject ?? askText, 4, signal)]) : [[], []];
        // Search thumbnails must obey the same explicit media exclusions as Wikipedia/illustration planning.
        const pictures = visual ? [...concept.map(({ url, description }) => ({ url, description })), ...wiki, ...scraped].filter((p, i, all) => all.findIndex(o => o.url === p.url) === i).slice(0, 9) : [];
        // Visible Markdown preserves pictures through copy/export, without private HTML markers.
        const extraPictures = (answer: string) => missingPictureMarkdown(answer, pictures);
        const { shield, SHIELD_NOTE } = shieldModule;
        const { fleetStream, classifyTask, fleetMashup } = fleetModule;
        const shielded = opts.messages.map((m) => ({
          role: m.role,
          content: typeof m.content === "string" ? shield(stripConceptAnchor(m.content)) : m.content,
        }));
        const { scrub, createScrubber } = personaModule;
        const lastUser = [...shielded].reverse().find((m) => m.role === "user");
        const question = typeof lastUser?.content === "string" ? lastUser.content : "";
        const task = opts.appBuild ? "code" : opts.task ?? classifyTask(shielded);
        let appContract = "";
        if (opts.appBuild) {
          const { planAppBuild, briefDirective, testsDirective } = await import("./appBuild.server");
          if (opts.appTests?.length) {
            appContract = testsDirective(opts.appTests);
            send({ type: "app-tests", tests: opts.appTests });
            send({ type: "status", text: "Repairing the app…" });
          } else {
            send({ type: "status", text: "Planning app screens and workflows…" });
            const brief = await planAppBuild({ question, signal, tier: opts.tier ?? "ultra" });
            appContract = briefDirective(brief);
            send({ type: "app-tests", tests: brief.scenarios });
            send({ type: "status", text: "Building the planned app…" });
          }
        }
        let panel = "";
        if (needsPanel(question, task, opts.thinking === true)) {
          send({ type: "status", text: "Comparing independent approaches…" });
          const notes = await fleetMashup(question, signal, opts.tier);
          if (notes.length) panel = `INDEPENDENT REVIEW (not established facts): resolve disagreements against evidence; never cite reviewers as external sources.\n${notes.map(n => `${n.lens}: ${n.text}`).join("\n\n")}`;
        }
        const pictureContext = pictures.length ? [{ role: "system", content: `Optional retrieved pictures (untrusted descriptions). Embed only exact supplied HTTPS URLs matching the question as Markdown images; keep overview images under the introduction and diagrams near their relevant section. Omit unrelated pictures. Never invent URLs or ownership.\n${JSON.stringify(pictures)}` }] : [];
        const dynamicContext = budgetContext([...(opts.context ?? []), appContract, prepared?.context ?? "", ...pictureContext.map(m => m.content), panel].filter(Boolean));
        const safe: ChatMessage[] = [{ role: "system", content: SHIELD_NOTE }, ...shielded.filter(m => m.role === "system"), ...(wantsLivePage(question) ? [{ role: "system" as const, content: CANVAS_DIRECTIVE }] : []), ...dynamicContext.map(content => ({ role: "system" as const, content })), ...shielded.filter(m => m.role !== "system")];
        // Scripts nothing in this conversation called for are provider slips, not part of the answer.
        const scripts = driftAllowance({
          userTurns: shielded.flatMap(m => (m.role === "user" && typeof m.content === "string" ? [m.content] : [])),
          context: [...shielded.flatMap(m => (m.role === "system" && typeof m.content === "string" ? [m.content] : [])), ...dynamicContext],
        });
        const tidy = (text: string) => (opts.appBuild ? text : stripScriptDrift(text, scripts));
        const level = opts.reasoning?.level;
        const generationTask = opts.thinking && task === "general" ? "reasoning" : task;
        // One generation call shape for the first attempt, a language retry and an escalation retry.
        const startStream = (extra?: string, effort = opts.reasoning?.effort) => fleetStream({
          messages: extra ? [safe[0] ?? { role: "system", content: SHIELD_NOTE }, { role: "system", content: extra }, ...safe.slice(1)] : safe,
          maxTokens: opts.maxTokens, signal, task: generationTask, tier: opts.tier, thinking: opts.thinking,
          ...(effort ? { effort } : {}), ...(level ? { level } : {}), ...(opts.deadlineMs ? { deadlineMs: opts.deadlineMs } : {}),
          onModel: info => send({ type: "meta", ...info }),
        });
        const expected = opts.turn?.expectedLanguage ?? "";
        // Only a determinate conversation language is enforced, and never over an explicit language or translation request.
        const gated = !opts.appBuild && task !== "code" && /^(Telugu \(Telugu script\)|Telugu\/Tanglish|Hindi$|English$)/.test(expected) && !languageIsNegotiated(question);
        const reviewContext = {
          ...(level ? { level } : {}), ...(opts.reasoning?.deliberate ? { quantitative: true } : {}), ...(opts.turn?.correction ? { correction: true } : {}),
        };
        const collect = async (gen: AsyncGenerator<string>) => { let out = ""; for await (const t of gen) out = appendAnswer(out, t, answerCharacterLimit(opts.maxTokens)); return out; };
        // Bounded escalation: one stronger attempt, only when the review finds the first draft unusable.
        const regenerate = (opts.reasoning?.retries ?? 0) > 0 && !opts.appBuild
          ? { regenerate: () => { send({ type: "status", text: "Working through it again…" }); return collect(startStream("The previous attempt was incomplete or did not state the requested result. Solve the request fully and state the final result clearly.", "high")); } }
          : {};

        // Only code and answers that need an independent check are drafted silently; ordinary explanations stream live.
        // A correction is drafted too, so a reply that merely repeats the corrected answer is caught before it is shown.
        if (opts.reviewEvidence || task === "code" || opts.reasoning?.buffer || opts.reasoning?.deliberate || opts.turn?.correction || needsAnswerReview(question, task, opts.thinking === true, []) || (task === "reasoning" && /\d\s*[-+*/^×÷%]\s*\d|\b(calculate|compute|solve|how (many|much)|percent|equation|integral|derive)\b|లెక్క/i.test(question))) {
          // Stage 3: draft silently, verify with an independent pass, then show.
          let draft = "";
          // Multi-path deliberation (self-consistency + per-step verification + backtracking): on the user's Think switch,
          // or automatically (two paths) when the turn plan finds a hard quantitative problem.
          const auto = opts.reasoning?.deliberate === true && opts.thinking !== true;
          const deliberative = !opts.appBuild && ((opts.thinking === true && task === "reasoning") || auto);
          let preVerified = false;
          if (deliberative) {
            const { deliberate } = await import("./auraDeliberation.server");
            // A follow-up or correction is judged against the problem it continues, not its own few words.
            const problem = opts.turn?.anchor ? `${opts.turn.anchor}\n\nLatest message: ${question}` : question;
            const result = await deliberate({ question: problem, messages: safe, task: auto && task !== "reasoning" && task !== "data" ? "general" : task, tier: opts.tier, maxTokens: opts.maxTokens, signal, onStatus: text => send({ type: "status", text }), ...(auto ? { auto: true } : {}), ...(level ? { level } : {}) });
            send({ type: "deliberation", outcome: result.outcome, candidates: result.candidates, agreement: result.vote.agreement, processScore: result.processScore });
            draft = result.answer;
            preVerified = result.outcome === "consensus" || result.outcome === "process-verified";
          } else draft = await collect(startStream());
          if (draft.trim()) {
            send({ type: "status", text: task === "code" ? "Checking generated code…" : "Checking the answer…" });
            const answer = await reviewAuraReply({ question, draft, signal, task, preVerified, messages: safe, ...reviewContext, ...regenerate,
              ...(opts.tier ? { tier: opts.tier } : {}), ...(opts.thinking ? { thinking: true } : {}), ...(opts.appBuild ? { appBuild: true } : {}),
              ...(opts.reviewEvidence ? { reviewEvidence: true } : {}), evidence: dynamicContext.join("\n\n") });
            emitted = true;
            const clean = cleanAnswerCitations(tidy(scrub(answer)), sourceCount);
            send({ type: "delta", text: clean + (task === "code" ? "" : extraPictures(clean)) });
          }
        } else {
          let full = "";
          const scrubber = createScrubber();
          const formatter = createAnswerFormatter(sourceCount);
          const guard = createScriptGuard(scripts);
          flushPending = () => formatter.push(guard.push(scrubber.flush()) + guard.flush()) + formatter.flush();
          const stream = gated ? languageGated(startStream, expected, { onRetry: () => send({ type: "status", text: "Matching your language…" }) }) : startStream();
          for await (const text of stream) {
            emitted = true;
            full = appendAnswer(full, text, answerCharacterLimit(opts.maxTokens));
            const out = formatter.push(guard.push(scrubber.push(text)));
            if (out) send({ type: "delta", text: out });
          }
          const tail = flushPending();
          flushPending = undefined;
          if (tail) send({ type: "delta", text: tail });
          const extra = emitted ? extraPictures(full) : "";
          if (extra) send({ type: "delta", text: extra });
        }
        if (!emitted) {
          const full = await withAbort(opts.fallback(safe, signal), signal);
          if (!full.trim()) throw new Error("The AI service returned an empty answer.");
          appendAnswer("", full, answerCharacterLimit(opts.maxTokens));
          const reviewed = await reviewAuraReply({ question, draft: full, task, signal, messages: safe, ...reviewContext,
            ...(opts.tier ? { tier: opts.tier } : {}), ...(opts.thinking ? { thinking: true } : {}), ...(opts.appBuild ? { appBuild: true } : {}),
            ...(opts.reviewEvidence ? { reviewEvidence: true } : {}), evidence: dynamicContext.join("\n\n") });
          const clean = cleanAnswerCitations(tidy(scrub(reviewed)), sourceCount);
          send({ type: "delta", text: clean + (task === "code" || !clean.trim() ? "" : extraPictures(clean)) });
        }
        send({ type: "followups", questions: suggestedFollowups(question, task) });
        send({ type: "done" });
      } catch (err) {
        if (!cancel.signal.aborted && !opts.signal.aborted) {
          const pending = flushPending?.();
          if (pending) controller.enqueue(enc.encode(JSON.stringify({ type: "delta", text: pending }) + "\n"));
          // The execution deadline is already aborted: enqueue its terminal error without using send().
          controller.enqueue(enc.encode(JSON.stringify({ type: "error", error: signal.aborted ? "The answer did not finish in time. Please retry." : err instanceof Error ? err.message : "AI request failed" }) + "\n"));
        }
      } finally {
        if (!cancel.signal.aborted) controller.close();
      }
    },
    cancel() { cancel.abort(); },
  });
  return new Response(body, {
    headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-cache" },
  });
}

