/**
 * Token streaming for typed chat. Streams from OpenRouter (OpenAI-compatible
 * SSE) and re-emits NDJSON events to the browser:
 *   {"type":"sources","sources":[...]}  {"type":"delta","text":"..."}
 *   {"type":"done"}  {"type":"error","error":"..."}
 * If streaming is unavailable, `fallback()` produces the full reply once.
 */
import type { ChatMessage } from "@/lib/omniroute/router.server";
import type { SearchResult } from "@/lib/websearch.server";
import { checkMath, needsPanel, suggestedFollowups, unverifiedResearchReply } from "@/lib/chatQuality";
import { wantsLivePage, livePageIssues, needsAnswerReview, CANVAS_DIRECTIVE } from "@/lib/chatIntent";
import { missingPictureMarkdown, stripConceptAnchor } from "@/lib/heroPictures";
import { withAbort } from "./auraAsync";
import { cleanAnswerCitations, createAnswerFormatter } from "./auraAnswerFormat";
export { wantsLivePage } from "@/lib/chatIntent";

export function streamChatResponse(opts: {
  messages: ChatMessage[];
  sources: SearchResult[];
  maxTokens: number;
  signal: AbortSignal;
  fallback: () => Promise<string>;
  tier?: "lite" | "ultra";
  thinking?: boolean;
  deadlineMs?: number;
  appBuild?: boolean;
  pictureSubject?: string;
  reviewEvidence?: boolean;
  prepare?: (send: (event: unknown) => void, signal: AbortSignal) => Promise<{ context: string; sources?: SearchResult[]; reply?: string }>;
}): Response {
  const enc = new TextEncoder();
  const cancel = new AbortController();
  const signal = AbortSignal.any([opts.signal, cancel.signal, AbortSignal.timeout(opts.appBuild ? 240_000 : opts.thinking ? 180_000 : 120_000)]);
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (o: unknown) => { signal.throwIfAborted(); controller.enqueue(enc.encode(JSON.stringify(o) + "\n")); };
      if (opts.sources.length) send({ type: "sources", sources: opts.sources });
      let emitted = false;
      let flushPending: (() => string) | undefined;
      try {
        send({ type: "status", text: opts.thinking ? "Deep reasoning…" : "Thinking…" });
        // Retrieval starts immediately while the model's local instructions load.
        // No speculative model call, extra search or cross-request promise cache.
        const [prepared, shieldModule, fleetModule, cognitionModule, personaModule] = await withAbort(Promise.all([
          opts.prepare?.(send, signal),
          import("@/lib/auraShield.server"),
          import("@/lib/auraFleet.server"),
          import("@/lib/auraCognition.server"),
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
        const { checkCode, verify } = cognitionModule;
        const shielded = opts.messages.map((m) => ({
          role: m.role,
          content: typeof m.content === "string" ? shield(stripConceptAnchor(m.content)) : m.content,
        }));
        const { scrub, createScrubber } = personaModule;
        const lastUser = [...shielded].reverse().find((m) => m.role === "user");
        const question = typeof lastUser?.content === "string" ? lastUser.content : "";
        const task = opts.appBuild ? "code" : classifyTask(shielded);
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
        const safe = [{ role: "system", content: SHIELD_NOTE }, ...shielded.filter(m => m.role === "system"), ...(wantsLivePage(question) ? [{ role: "system", content: CANVAS_DIRECTIVE }] : []), ...(appContract ? [{ role: "system", content: appContract }] : []), ...(prepared?.context ? [{ role: "system", content: prepared.context }] : []), ...pictureContext, ...(panel ? [{ role: "system", content: panel }] : []), ...shielded.filter(m => m.role !== "system")];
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
          } else for await (const t of stream) draft += t;
          if (draft.trim()) {
            const issues = task === "code" ? [...checkCode(draft), ...livePageIssues(question, draft)] : checkMath(draft);
            let answer = draft;
            if (opts.reviewEvidence || opts.appBuild || (!(preVerified && !issues.length) && needsAnswerReview(question, task, opts.thinking === true, issues))) {
              send({ type: "status", text: task === "code" ? "Checking generated code…" : "Checking the answer…" });
              const checked = await verify({ question, draft, issues, signal, tier: opts.tier, task, evidence: appContract || prepared?.context || "", ...(opts.appBuild ? { appBuild: true } : {}) });
              answer = checked.answer;
              if (opts.reviewEvidence && (checked.review === "unavailable" || !prepared?.context?.trim())) answer = unverifiedResearchReply(question);
              if (checked.review === "unavailable" && task === "code") throw new Error("The answer review did not finish. Please retry; no unreviewed draft was shown.");
            }
            const remaining = task === "code" ? [...checkCode(answer), ...livePageIssues(question, answer)] : checkMath(answer);
            if (remaining.length && task === "code") throw new Error("The generated code did not pass syntax checks. Please retry; no broken preview was opened.");
            if (remaining.length) {
              // Never display known false equations or pretend that an unavailable reviewer succeeded.
              const { replyLanguage } = await import("./replyLanguage");
              const lang = replyLanguage(question);
              answer = /Tanglish/.test(lang) ? "Ee calculation ni nammakanga verify cheyalekapoyanu." : /Telugu/.test(lang) ? "ఈ లెక్కను నమ్మకంగా నిర్ధారించలేకపోయాను." : "I couldn't reliably verify this calculation.";
            }
            emitted = true;
            const clean = cleanAnswerCitations(scrub(answer), sourceCount);
            send({ type: "delta", text: clean + (task === "code" ? "" : extraPictures(clean)) });
          }
        } else {
          let full = "";
          const scrubber = createScrubber();
          const formatter = createAnswerFormatter(sourceCount);
          flushPending = () => formatter.push(scrubber.flush()) + formatter.flush();
          for await (const text of stream) {
            emitted = true;
            full += text;
            const out = formatter.push(scrubber.push(text));
            if (out) send({ type: "delta", text: out });
          }
          const tail = flushPending();
          flushPending = undefined;
          if (tail) send({ type: "delta", text: tail });
          const extra = emitted ? extraPictures(full) : "";
          if (extra) send({ type: "delta", text: extra });
        }
        if (!emitted) {
          const full = await withAbort(opts.fallback(), signal);
          if (!full.trim()) throw new Error("The AI service returned an empty answer.");
          const clean = cleanAnswerCitations(scrub(full), sourceCount);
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

