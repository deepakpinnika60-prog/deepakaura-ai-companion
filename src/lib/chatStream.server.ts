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
  pictureSubject?: string;
  reviewEvidence?: boolean;
  /** AURA Brain V2 decision: the provider task chosen centrally for this turn. */
  task?: import("./auraFleet.server").Task;
  brain?: Record<string, unknown>;
  prepare?: (send: (event: unknown) => void, signal: AbortSignal) => Promise<{ context: string; sources?: SearchResult[]; reply?: string }>;
}): Response {
  const enc = new TextEncoder();
  const cancel = new AbortController();
  const signal = AbortSignal.any([opts.signal, cancel.signal, AbortSignal.timeout(opts.appBuild ? 240_000 : opts.thinking ? 180_000 : 120_000)]);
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
          send({ type: "status", text: "Planning app screens and workflows…" });
          const { planAppBuild, briefDirective } = await import("./appBuild.server");
          const brief = await planAppBuild({ question, signal, tier: opts.tier ?? "ultra" });
          appContract = briefDirective(brief);
          send({ type: "app-tests", tests: brief.scenarios });
          send({ type: "status", text: "Building the planned app…" });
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
        const stream = fleetStream({ messages: safe, maxTokens: opts.maxTokens, signal, task: opts.thinking && task === "general" ? "reasoning" : task, tier: opts.tier, thinking: opts.thinking, ...(opts.deadlineMs ? { deadlineMs: opts.deadlineMs } : {}), onModel: info => send({ type: "meta", ...info }) });

        // Only code and answers that need an independent check are drafted silently; ordinary explanations stream live.
        if (opts.reviewEvidence || task === "code" || needsAnswerReview(question, task, opts.thinking === true, []) || (task === "reasoning" && /\d\s*[-+*/^×÷%]\s*\d|\b(calculate|compute|solve|how (many|much)|percent|equation|integral|derive)\b|లెక్క/i.test(question))) {
          // Stage 3: draft silently, verify with an independent pass, then show.
          let draft = "";
          // Deep reasoning: multi-path deliberation (self-consistency + per-step verification + backtracking).
          const deliberative = opts.thinking === true && !opts.appBuild && task === "reasoning";
          let preVerified = false;
          if (deliberative) {
            const { deliberate } = await import("./auraDeliberation.server");
            const result = await deliberate({ question, messages: safe, task, tier: opts.tier, maxTokens: opts.maxTokens, signal, onStatus: text => send({ type: "status", text }) });
            send({ type: "deliberation", outcome: result.outcome, candidates: result.candidates, agreement: result.vote.agreement, processScore: result.processScore });
            draft = result.answer;
            preVerified = result.outcome === "consensus" || result.outcome === "process-verified";
          } else for await (const t of stream) draft = appendAnswer(draft, t, answerCharacterLimit(opts.maxTokens));
          if (draft.trim()) {
            send({ type: "status", text: task === "code" ? "Checking generated code…" : "Checking the answer…" });
            const answer = await reviewAuraReply({ question, draft, signal, task, preVerified, messages: safe,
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
          const reviewed = await reviewAuraReply({ question, draft: full, task, signal, messages: safe,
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

