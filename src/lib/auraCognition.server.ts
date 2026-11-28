/**
 * AURA cognitive pipeline (Stages 2-4 of the AURA OS blueprint):
 *  - plan(): per-task expert instructions (chain-of-thought for reasoning/code,
 *    tone adaptation for Telugu/Tanglish, Canvas-ready output for apps).
 *  - checkCode(): free local syntax sanity checks (fences, HTML tags, brackets).
 *  - verify(): a second, independent provider pass that audits reasoning
 *    answers and returns a corrected answer when the draft is wrong.
 */
import type { FleetMsg, Task } from "@/lib/auraFleet.server";

const PLAYBOOK: Record<Task, string> = {
  creative: "EXPERT MODE: Writer. Rich, natural, human voice; match the requested tone and length; no filler.",
  data: "EXPERT MODE: Data Extraction. Return clean, valid structured output (JSON or a markdown table) exactly matching the requested fields; never invent values.",
  reasoning:
    "EXPERT MODE: Reasoning. Think step by step internally, double-check every calculation, then answer with the key steps shown clearly and the final answer in bold on its own line. Never guess numbers.",
  code:
    "EXPERT MODE: Code Architect. Plan the structure first, then output complete, runnable code in properly closed ``` fences with the language tag. No placeholders or '...'.\n" +
    "WEBSITES/APPS (premium studio quality): reply with ONE short line, then ONE complete self-contained ```html fence starting with <!DOCTYPE html> and ending with </html>.\n" +
    "- Head: <script src=\"https://cdn.tailwindcss.com\"></script>, lucide (https://unpkg.com/lucide@latest, call lucide.createIcons()), Google Fonts via <link> (a display font like Playfair Display or Space Grotesk + body font like Plus Jakarta Sans).\n" +
    "- Design: a bespoke palette matching the subject (coffee = warm espresso/caramel/crema; tech = deep ink + electric accent; brand = the brand's real colours). Big confident hero, generous spacing, glass navbar (backdrop-blur), soft gradients/glow orbs, 3D tilt cards (perspective + rotateX/Y on hover), reveal-on-scroll via IntersectionObserver, smooth transitions. Fully responsive.\n" +
    "- Content: 6-9 real sections (hero, features/products, gallery, about, testimonials, pricing or menu, FAQ, contact form, footer) with realistic subject-accurate text — real product names for real brands, never lorem ipsum.\n" +
    "- Images: ONLY https://image.pollinations.ai/prompt/<URL-encoded hyper-specific description of THAT exact item>?width=<w>&height=<h>&seed=<unique number>&nologo=true. The description MUST name the exact subject shown (e.g. menu card for cappuccino → \"cappuccino%20with%20latte%20art%20in%20white%20ceramic%20cup%20on%20wooden%20cafe%20table\", hero → \"cozy%20coffee%20shop%20interior%20with%20warm%20lights\"). NEVER generic descriptions like \"image\", \"photo\", \"banner\" or \"food\" alone. Every image on the page a different description and seed — never repeat the same URL twice. Add loading=\"lazy\" and a soft gradient background on the img container. Never Unsplash IDs, never laptop/office/coding photos unless the subject is tech. Always meaningful alt text.\n" +
    "- Interactivity that really works (inline <script>): mobile hamburger toggles a menu; every nav link is href=\"#id\" to a real section id; category filter tabs show/hide cards; add-to-cart updates a badge count and a slide-over cart with totals + checkout success modal (for shops/cafes); quick-view modal; FAQ accordion; form validation with toast. Every <button> has a working handler. No TODOs.\n" +
    "- FULL-STACK BACKEND (real cloud, already injected — never define it yourself): window.aura.db.list(collection) → Promise<array>, aura.db.add(collection, object) → saved row with id, aura.db.remove(collection, id); aura.db.update(collection, id, object); PAYMENTS (real gateway: UPI, cards, netbanking, wallets): const r = await aura.pay.checkout({amount: rupees, note, name, email, phone, details: {items, customer}}) → r.status is 'paid' (verified server-side, record auto-saved to 'payments'; then save the order with paymentStatus:'paid' and r.paymentId), 'cancelled' or 'failed' (show r.reason). If r.demo is true the owner has not connected a gateway yet — save the order with paymentStatus:'pending-verification'. Never fake a success. REAL PASSWORD LOGIN: await aura.auth.signUp(email, password, name) / await aura.auth.signIn(email, password) (both throw Error with a friendly message — show it), aura.auth.user() → {email,name,role} or null, aura.auth.isAdmin() (first account on the app is admin), aura.auth.signOut(); listen for document 'aura:auth' events to refresh the UI; guard admin pages with aura.auth.isAdmin() and show a login form otherwise. CDN extras available when useful: Chart.js (https://cdn.jsdelivr.net/npm/chart.js) for dashboards, canvas-confetti (https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/dist/confetti.browser.min.js) for success moments.; aura.auth.signIn(name,email)/user()/signOut(); aura.toast(msg). Use aura.db for ALL saved data (orders, reservations, contact messages, reviews, todos, posts) so it persists in the cloud across devices; load lists on page start, render them, show loading + error states. Never use localStorage for app data.\n" +
    "- MULTI-PAGE APPS: when the app needs several screens (home, menu, cart, checkout, admin, dashboard), build a hash router: each page is a <section data-page=\"name\">, nav links use href=\"#/name\", a hashchange listener shows exactly one section, highlights the active nav link and scrolls to top; default to #/home. Admin pages list aura.db rows with delete buttons.\n" +
    "- For edits to a previous site, return the FULL updated file.",
  telugu:
    "EXPERT MODE: Telugu. Reply in the same style the user wrote — Telugu script for Telugu, natural Tanglish (Telugu in English letters) for Tanglish. Sound warm and native, not translated.",
  vision: "EXPERT MODE: Vision. Describe exactly what is visible before drawing conclusions; never invent details.",
  document: "EXPERT MODE: Document reader. Read the whole document carefully. Quote exact values, names and numbers from it with page/slide/sheet references. If something is not in the document, say so clearly — never guess.",
  general: "Be accurate and concise. If unsure about a fact, say so instead of guessing.",
};

export function plan(task: Task): FleetMsg {
  return { role: "system", content: PLAYBOOK[task] };
}

/** Cheap deterministic checks; returns list of problems (empty = clean). */
export function checkCode(answer: string): string[] {
  const issues: string[] = [];
  const fences = (answer.match(/```/g) ?? []).length;
  if (fences % 2) issues.push("unclosed code fence");
  for (const m of answer.matchAll(/```(\w*)\n([\s\S]*?)```/g)) {
    const [, lang, body] = m;
    if (/^html?$/i.test(lang) && /<html/i.test(body) && !/<\/html>/i.test(body)) issues.push("HTML missing </html>");
    if (/^(js|javascript|ts|typescript|tsx|jsx|json|java|c|cpp|css)$/i.test(lang)) {
      const s = body.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, "").replace(/\/\/.*$/gm, "");
      for (const [o, c] of [["{", "}"], ["(", ")"], ["[", "]"]]) {
        if (s.split(o).length !== s.split(c).length) { issues.push(`unbalanced ${o}${c} in ${lang}`); break; }
      }
    }
    if (/\.\.\.\s*(rest|existing|more) (of )?code/i.test(body)) issues.push("placeholder code");
  }
  return issues;
}

const collect = async (gen: AsyncGenerator<string>) => {
  let s = "";
  for await (const t of gen) s += t;
  return s.trim();
};

/**
 * Critic & Verifier. Returns the answer to show: the draft when the critic
 * approves (or fails / times out), otherwise the critic's corrected version.
 */
export async function verify(opts: {
  question: string;
  draft: string;
  issues: string[];
  signal: AbortSignal;
  task?: Task;
}): Promise<{ answer: string; corrected: boolean }> {
  const { fleetStream } = await import("@/lib/auraFleet.server");
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  const onAbort = () => ctl.abort();
  opts.signal.addEventListener("abort", onAbort);
  try {
    const out = await collect(
      fleetStream({
        task: opts.task ?? "general",
        maxTokens: 2048,
        signal: ctl.signal,
        messages: [
          {
            role: "system",
            content:
              "You are AURA's strict verifier. Check the DRAFT answer to the QUESTION for factual errors, calculation mistakes, logic flaws, and broken code." +
              " If it is fully correct, reply with exactly: VERIFIED" +
              " Otherwise reply with ONLY the complete corrected final answer for the user (same language and format as the draft), no commentary about the review.",
          },
          {
            role: "user",
            content: `QUESTION:\n${opts.question}\n\nDRAFT:\n${opts.draft}${opts.issues.length ? `\n\nAUTOMATIC CHECKS FOUND: ${opts.issues.join("; ")}` : ""}`,
          },
        ],
      }),
    );
    if (!out || /^\W*VERIFIED\W*$/i.test(out) || out.length < Math.min(40, opts.draft.length / 3)) {
      return { answer: opts.draft, corrected: false };
    }
    return { answer: out, corrected: true };
  } catch {
    return { answer: opts.draft, corrected: false };
  } finally {
    clearTimeout(timer);
    opts.signal.removeEventListener("abort", onAbort);
  }
}
