/** MAX Digital Employees: eight role presets (SOP, deliverables, approval limits, KPIs) plus the approval-queue format. Pure — no I/O. */
export type EmployeeId = "ecommerce" | "recruitment" | "support" | "sdr" | "finance" | "travel" | "marketing" | "logistics";
export type Employee = {
  id: EmployeeId; title: string; short: string; purpose: string; platforms: string[];
  steps: string[]; deliverables: string[]; approvals: string; kpis: string[]; example: string;
};

export const EMPLOYEES: Employee[] = [
  {
    id: "ecommerce", title: "E-commerce Operations", short: "Catalogue, stock, orders, shipping & returns",
    purpose: "Keeps product information accurate, orders moving, stock levels updated and customer returns organised.",
    platforms: ["Shopify", "Amazon Seller Central", "Flipkart Seller Hub", "WooCommerce", "Shiprocket"],
    steps: [
      "Identify the store, sales channels and operating rules from the authorised account.",
      "Create or update listings: titles, descriptions, variants, SKUs, images, categories, attributes and prices.",
      "Check inventory across warehouses and channels; flag low-stock or mismatched records.",
      "Review new orders, validate details and organise fulfilment and shipping labels where permitted.",
      "Update tracking details and monitor delayed, failed or returned deliveries.",
      "Process return requests by store policy; prepare refunds or replacements for approval.",
      "Reconcile orders, stock movements, returns and sales; find duplicates or unexplained differences.",
      "Verify every saved change and produce the daily operations summary.",
    ],
    deliverables: ["Updated catalogue with a record of changed fields", "Inventory status with low / out-of-stock exceptions", "Orders ready for fulfilment with shipment references", "Returns & refunds queue with policy checks", "Daily operations report: completed, pending, failed"],
    approvals: "refunds above the limit, unusual price changes, bulk catalogue changes, order cancellations and any financial commitment; never invent product facts or alter regulated claims",
    kpis: ["Order processing time", "Inventory accuracy", "Listing completeness", "Return resolution time", "Actions verified"],
    example: "Check stock for all active SKUs in my store, list today's unfulfilled orders with what each needs to ship, and show me returns that need approval. Do not issue refunds.",
  },
  {
    id: "recruitment", title: "Recruitment / HR", short: "Job posts, candidates, screening & interviews",
    purpose: "Handles recruitment administration so HR can focus on evaluating candidates and human conversations.",
    platforms: ["Greenhouse", "Lever", "Zoho Recruit", "Workday", "Career pages", "Calendar & email"],
    steps: [
      "Turn the approved job description into requirements, screening questions and qualifications.",
      "Publish or update the listing on authorised portals and verify it is visible and accurate.",
      "Collect applications: candidate details, CVs, contact information and status.",
      "Compare job-related resume information with the published requirements using transparent criteria.",
      "Create or update candidate records and remove confirmed duplicates.",
      "Check authorised calendars and propose suitable interview slots.",
      "Prepare approved scheduling messages, reminders and status updates from templates.",
      "Prepare interview packs and a hiring pipeline summary for the recruiter.",
    ],
    deliverables: ["Published postings with verified links", "Structured candidate profiles with sources", "Recruiter-review shortlist with disclosed criteria", "Interview slots and candidate messages", "Pipeline report: stage, next action, overdue"],
    approvals: "any hiring or rejection decision, offer letters, compensation and final candidate communications; never infer protected characteristics",
    kpis: ["Application to first review", "Scheduling turnaround", "Record completeness", "Duplicate / entry error rate", "Recruiter time saved"],
    example: "Review the new applications for our Software Engineer vacancy in my email, compare job-related skills with the requirements, prepare a shortlist for my review and propose interview slots from my calendar. Do not reject anyone.",
  },
  {
    id: "support", title: "Customer Support", short: "Tickets, order questions, replies & escalations",
    purpose: "Resolves routine customer issues by checking order and account facts and replying with approved knowledge.",
    platforms: ["Zendesk", "Freshdesk", "Intercom", "Gorgias", "Shopify", "CRM & knowledge base"],
    steps: [
      "Prioritise the queue by urgency, customer impact, service-level deadline and issue type.",
      "Read each conversation and retrieve the order, shipment, subscription or account facts.",
      "Classify the issue, detect duplicates and match it to an approved support workflow.",
      "Draft a clear reply using company policy and verified account facts.",
      "Prepare low-risk fixes where permitted: address update before dispatch, resend, replacement request.",
      "Escalate complaints, fraud, safety, legal threats, account-security issues and policy exceptions.",
      "Prepare ticket tags, internal notes, status, owner and next-action date.",
      "Verify the ticket reflects the real resolution and summarise the queue.",
    ],
    deliverables: ["Prioritised, categorised ticket queue", "Reply drafts grounded in verified facts", "Escalation list with reasons", "Ticket updates ready to apply", "Queue summary with SLA risks"],
    approvals: "refunds, compensation, policy exceptions, account-security changes and any reply to an angry, legal or safety case",
    kpis: ["First response time", "Resolution time", "Escalation accuracy", "Reopen rate", "Replies verified"],
    example: "Go through the customer emails in my inbox from the last 2 days, sort them by urgency, draft replies from the facts in each mail, and list anything that needs a refund or escalation for me.",
  },
  {
    id: "sdr", title: "Sales Development (SDR)", short: "Prospects, CRM records & outreach drafts",
    purpose: "Finds potential customers, keeps records accurate and organises follow-ups for the sales team.",
    platforms: ["HubSpot", "Salesforce", "Zoho CRM", "Company websites", "Business directories", "Email & calendar"],
    steps: [
      "Read the target profile: industry, geography, company size and exclusions.",
      "Find companies from approved sources and verify each fits the profile.",
      "Visit company websites to collect public business details with source links.",
      "Prepare CRM company and contact records, checking for duplicates first.",
      "Qualify leads with agreed fields and record the evidence behind each.",
      "Write personalised first-touch drafts from verified business context.",
      "Leave outreach as drafts unless the channel, audience and campaign are authorised.",
      "Plan follow-ups and meetings and write a handoff note for the account executive.",
    ],
    deliverables: ["Verified prospect list with source URLs", "Duplicate-checked CRM records", "Qualification notes tied to criteria", "Outreach drafts for review", "Follow-up plan and sales handoff"],
    approvals: "bulk outreach, campaign launches, pricing promises, contract commitments and product claims not in approved material; follow privacy and anti-spam rules",
    kpis: ["Qualified leads per week", "CRM completeness", "Duplicate rate", "Follow-up completion", "Discovery to handoff time"],
    example: "Find 20 Hyderabad software companies with 50-500 employees that could need our product, verify each from its website with links, qualify them, and write a personalised first email for each as a draft.",
  },
  {
    id: "finance", title: "Finance & Accounts Payable", short: "Invoices, PO matching & payment proposals",
    purpose: "Collects invoices, extracts and matches their details, and prepares transactions for approval.",
    platforms: ["Zoho Books", "QuickBooks", "Xero", "Tally", "Vendor portals", "Secure folders"],
    steps: [
      "Collect invoices from the approved inbox, vendor portals or folders.",
      "Extract supplier, invoice number, date, tax, PO reference, line items, currency and total.",
      "Check for duplicates, missing fields, unusual totals and inconsistent supplier details.",
      "Match invoices against purchase orders, goods-received records and vendor data.",
      "Prepare draft bills or accounting entries by the configured rules.",
      "Route exceptions: quantity or tax mismatches, missing POs, new bank details.",
      "Prepare a payment proposal with due dates and supporting documents.",
      "After an authorised person pays, verify the status and reconcile the invoice.",
    ],
    deliverables: ["Invoice register with source references", "Duplicate & mismatch exception report", "Draft bills ready for review", "Payment proposal with due dates", "Reconciliation summary and audit trail"],
    approvals: "every payment or payment batch, vendor bank-detail changes, write-offs, tax-sensitive adjustments and unusual transactions; extracted figures are not verified accounting truth",
    kpis: ["Invoice processing time", "First-pass match rate", "Duplicates caught", "Unmatched invoice age", "Posting accuracy"],
    example: "Process the invoice files I attached: extract every field into an invoice register spreadsheet, flag duplicates and mismatches, and prepare a payment proposal by due date. Do not approve or release any payment.",
  },
  {
    id: "travel", title: "Travel Booking", short: "Compare fares & hotels, prepare bookings",
    purpose: "Runs business-travel admin from comparing options to preparing bookings and keeping itineraries current.",
    platforms: ["Airline sites", "Hotel sites", "Booking.com", "IRCTC & bus portals", "Calendar", "Expense tools"],
    steps: [
      "Read the request: traveller, destination, dates, flexibility, budget and travel policy.",
      "Search approved portals for flights, hotels, rail or ground transport that match.",
      "Compare total cost, baggage, cancellation terms, travel time, location and policy fit.",
      "Present options with clear trade-offs and restrictions such as non-refundable fares.",
      "After approval, prepare traveller details for the authorised booking flow.",
      "Verify confirmation numbers, names, dates, ticket status and hotel details.",
      "Build the itinerary and calendar entries; store confirmations in the approved place.",
      "Watch for schedule changes and prepare rebooking or cancellation options.",
    ],
    deliverables: ["Policy-compliant option comparison", "Booking draft for approval", "Verified itinerary", "Change alerts & rebooking options", "Expense-ready booking record"],
    approvals: "any purchase, ticket issue, hotel reservation, cancellation or non-refundable commitment; card details only through the secure take-over; escalate visa, medical and safety questions",
    kpis: ["Time to prepare options", "Policy compliance", "Booking error rate", "Change response time", "Cost vs budget"],
    example: "Plan a business trip from Hyderabad to Singapore for the dates I give: compare flights and hotels with total cost and cancellation rules, and prepare the best booking for my approval. Do not buy anything.",
  },
  {
    id: "marketing", title: "Digital Marketing Ops", short: "Campaign setup, links, tracking & spend",
    purpose: "Executes the operational side of marketing: campaign setup, asset checks, tracking and delivery monitoring.",
    platforms: ["Meta Ads Manager", "Google Ads", "Google Analytics", "WordPress", "Shopify", "Email marketing"],
    steps: [
      "Read the brief: audience, objective, budget, dates, landing page and brand rules.",
      "Check creatives, copy, links, tracking parameters and disclosures are available and approved.",
      "Draft campaign structure, ad groups, targeting, placements and ads.",
      "Map approved images, videos and copy to each ad; check destination URLs.",
      "Set budgets, schedules, conversion tracking and naming conventions per the brief.",
      "Run the pre-launch checklist: broken links, wrong dates, missing assets, policy issues, caps.",
      "Send the campaign for approval; publish only inside explicitly authorised limits.",
      "Monitor delivery, spend and disapprovals; recommend optimisations.",
    ],
    deliverables: ["Campaign draft with settings & assets", "Landing-page check", "Pre-launch checklist & policy warnings", "Spend & delivery monitor", "Performance summary with changes"],
    approvals: "launches, budget increases, audience expansion, major creative changes and public claims; hard spend caps; no misleading claims or unlicensed assets",
    kpis: ["Setup time", "Budget pacing", "Ad rejection rate", "Tracking health", "Cost per lead / ROAS"],
    example: "Prepare a draft Meta campaign plan from my brief: check my landing page and its links, write the ad copy variants, set the targeting, budget and schedule, and run a pre-launch checklist for my approval before publishing.",
  },
  {
    id: "logistics", title: "Logistics Coordinator", short: "Couriers, labels, tracking & exceptions",
    purpose: "Coordinates dispatch across order systems and courier portals so orders ship, track and recover quickly.",
    platforms: ["Shiprocket", "Delhivery", "Blue Dart", "Shopify", "WooCommerce", "Tracking tools"],
    steps: [
      "Collect ready-to-ship orders and validate addresses and package details.",
      "Check serviceability, courier options, delivery time, weight, dimensions and cost.",
      "Pick a courier by the configured rules and prepare shipment records.",
      "Prepare labels, manifests and pickup requests and verify they match the right orders.",
      "Prepare tracking IDs and shipment status updates for the store.",
      "Monitor in-transit shipments for delays, failed attempts, address problems and RTO risk.",
      "Prepare courier support requests and customer updates from approved templates.",
      "Reconcile dispatched orders, courier invoices, deliveries and exceptions.",
    ],
    deliverables: ["Shipments linked to the correct orders", "Labels, manifests & pickup plan", "Exception queue for at-risk shipments", "Customer / courier updates", "Dispatch & courier reconciliation"],
    approvals: "high-value shipments, unusual courier charges, address changes after dispatch, cancellations and compensation or refund commitments; protect customer addresses and phones",
    kpis: ["Order-to-dispatch time", "Pickup success", "On-time delivery", "Failed / RTO rate", "Cost per shipment"],
    example: "Compare courier rates and delivery times from Hyderabad to Mumbai, Delhi and Bengaluru for a 2 kg parcel on Shiprocket, Delhivery and Blue Dart, pick the best per city within ₹150, and flag anything I must approve.",
  },
];

export type EmployeeConfig = { business?: string; systems?: string; limit?: string; rules?: string; autopilot?: boolean };

/** Finds the employee named by a goal tag like "[Employee: finance]" or "[Employee: Travel Booking]". */
export function employeeOf(goal: string): Employee | null {
  const m = goal.match(/^\s*\[employee:\s*([^\]]{1,60})\]/i);
  if (!m) return null;
  const k = m[1].trim().toLowerCase();
  return EMPLOYEES.find((e) => e.id === k || e.title.toLowerCase() === k) ?? null;
}

/** The goal the MAX composer starts with: role tag, the user's saved setup, then the task. */
export function employeeGoal(e: Employee, cfg: EmployeeConfig, task: string): string {
  const setup = [
    cfg.business?.trim() && `Business: ${cfg.business.trim()}`,
    cfg.systems?.trim() && `Systems I use: ${cfg.systems.trim()}`,
    cfg.limit?.trim() && `Approval limit: ${cfg.limit.trim()}`,
    cfg.rules?.trim() && `House rules: ${cfg.rules.trim()}`,
    cfg.autopilot && "Autopilot: on",
  ].filter(Boolean).join(". ");
  return `[Employee: ${e.id}] ${setup ? `${setup}.\n` : ""}Task: ${task}`.slice(0, 2000);
}

/** Planner rules for an employee task: the role SOP inside the Receive → Plan → Execute → Verify → Escalate → Report cycle. */
export function employeePlan(e: Employee, computer: boolean): string {
  return `\nMODE: DIGITAL EMPLOYEE — ${e.title}. Work like this employee through the cycle Receive → Plan → Execute → Verify → Escalate → Report.
ROLE PROCEDURE:\n${e.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}
Plan 6-12 steps: app steps that read the user's own connected apps (mail, calendar, files, CRM/store plugins) whenever the task concerns their data; researcher steps for public facts (company sites, rates, fares, policies); analyst steps titled "Execute: ..." that perform the role's checks (extract, match, deduplicate, classify, compare, apply the user's rules and approval limit); one analyst step "Verify: cross-check every record" that re-checks each ID, figure and date against the notes and lists what could not be verified;${computer ? " a coder step that builds the role's deliverable files (an .xlsx register/tracker and a .docx report);" : ""} then a writer step "Report". After the report MAX does the WEB items itself on the cloud browser (opens the site, fills, clicks, verifies) but never presses the final pay/submit/book or types passwords/OTP — those, and every email, wait for the user's approval. Needs approval: ${e.approvals}.`;
}

/** Reviewer rules for an employee report, including the exact approval-queue lines the page turns into buttons. */
export function employeeReport(e: Employee): string {
  return `\nThis is a DIGITAL EMPLOYEE report for ${e.title}. After the headline use these sections: "## Completed" (only what MAX really did — read, checked, compared, prepared; never claim a website change, send, booking or payment happened); "## Deliverables" (${e.deliverables.join("; ")}); "## Exceptions & escalations" (conflicts, missing data, items over the approval limit, anything about: ${e.approvals}); "## Audit trail" (numbered: step → app or site → evidence such as IDs, links, figures); "## Performance" (these measures when this run shows them, otherwise "not measurable yet": ${e.kpis.join(", ")}); then "## Ready for your approval" with at most 6 lines in EXACTLY these forms:
- WEB: <one complete instruction for AURA's Web Operator naming the website and the exact data to enter; it stops before pay, submit and OTP>
- EMAIL: <recipient address copied from the goal or notes> | <subject> | <body, write \\n for new lines>
- DECIDE: <a decision only the user can make>
Only use EMAIL when that exact address appears in the goal or notes. Email drafts must never say something was done (refund issued, escalation logged, booking made) unless the notes show it happened — offer or propose it instead. Then the Sources line and the NEXT line as usual.`;
}

export type Handoff =
  | { kind: "web"; text: string; resume?: WebResume }
  | { kind: "email"; to: string; subject: string; body: string }
  | { kind: "decide"; text: string };

/** A paused cloud-browser session: only an encrypted, owner-bound token — never the raw browser address. */
export type WebResume = { sealed: string; secret?: boolean };
const RESUME_RE = /\s*⟦r:([so]):([A-Za-z0-9_.-]{20,2000})⟧/;
/** Hidden tag on a WEB queue line so Approve resumes the same page (the server decrypts it). */
export function resumeTag(r: WebResume): string {
  return `⟦r:${r.secret ? "s" : "o"}:${r.sealed}⟧`;
}
function readResume(text: string): { text: string; resume?: WebResume } {
  const m = text.match(RESUME_RE);
  const clean = text.replace(/\s*⟦r:[^⟧]*⟧/g, "").trim();
  if (!m || !m[2]) return { text: clean };
  return { text: clean, resume: { sealed: m[2], ...(m[1] === "s" ? { secret: true } : {}) } };
}
/** Stable key for one website action of one task, so it never runs twice. */
export function webActionKey(taskId: string, text: string): string {
  const t = text.replace(/\s*⟦r:[^⟧]*⟧/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return `${taskId.slice(0, 8)}-${h.toString(36)}`;
}
const QUEUE_HEAD = /^#{1,4}\s*\**\s*(ready for your approval|waiting for your approval|approval queue)\b.*$/im;
const EMAIL_RE = /^[^\s@|]+@[^\s@|]+\.[a-z]{2,}$/i;

/** Pulls the approval queue out of a report: the report without that section, plus its parsed items. */
export function splitHandoffs(md: string): { report: string; actions: Handoff[] } {
  const head = md.match(QUEUE_HEAD);
  if (!head || head.index === undefined) return { report: md, actions: [] };
  const start = head.index;
  const rest = md.slice(start + head[0].length);
  const end = rest.search(/^(#{1,4}\s|---\s*$|\**sources\**\s*:|NEXT:)/im);
  const body = end < 0 ? rest : rest.slice(0, end);
  const after = end < 0 ? "" : rest.slice(end);
  const actions: Handoff[] = [];
  for (const raw of body.split("\n")) {
    const line = raw.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").replace(/\*\*/g, "").trim();
    const m = line.match(/^(web|email|decide)\s*:\s*(.+)$/i);
    if (!m) continue;
    const kind = m[1].toLowerCase();
    const text = m[2].trim();
    if (kind === "email") {
      const [to = "", subject = "", ...bodyParts] = text.split("|").map((p) => p.trim());
      const addr = to.replace(/^<|>$/g, "");
      if (EMAIL_RE.test(addr) && subject) actions.push({ kind: "email", to: addr, subject: subject.slice(0, 200), body: bodyParts.join(" | ").replace(/\\n/g, "\n").slice(0, 4000) });
    } else if (text.length >= 12) {
      if (kind === "web") { const r = readResume(text); actions.push({ kind: "web", text: r.text.slice(0, 600), ...(r.resume ? { resume: r.resume } : {}) }); }
      else actions.push({ kind: "decide", text: text.slice(0, 600) });
    }
    if (actions.length >= 6) break;
  }
  return { report: `${md.slice(0, start).trimEnd()}${after ? `\n\n${after.trimStart()}` : ""}`.trim(), actions };
}

/** Keeps only safe approval items — an email address must appear in the evidence (goal + notes), never invented — and re-writes the section at the end. */
export function guardHandoffs(md: string, evidence: string): string {
  const { report, actions } = splitHandoffs(md);
  if (!QUEUE_HEAD.test(md)) return md;
  const ev = evidence.toLowerCase();
  const kept = actions.filter((a) => a.kind !== "email" || ev.includes(a.to.toLowerCase()));
  if (!kept.length) return report;
  const line = (a: Handoff) => a.kind === "email" ? `- EMAIL: ${a.to} | ${a.subject} | ${a.body.replace(/\n/g, "\\n")}` : `- ${a.kind.toUpperCase()}: ${a.text}`;
  return `${report}\n\n## Ready for your approval\n${kept.map(line).join("\n")}`;
}

export const CYCLE = ["Receive", "Plan", "Execute", "Verify", "Escalate", "Report"] as const;
/** How many cycle stages are finished (0-6) for an employee task, from its plan and status. */
export function cycleDone(t: { status: string; plan: { role: string; title: string; status: string }[] }): number {
  if (t.status === "done") return 6;
  if (!t.plan.length) return 1;
  const finished = (f: (s: { role: string; title: string }) => boolean) => t.plan.filter(f).every((s) => s.status !== "pending");
  const verify = (s: { title: string }) => /^verify/i.test(s.title);
  if (!finished((s) => ["researcher", "app", "analyst", "coder"].includes(s.role) && !verify(s))) return 2;
  if (!finished(verify)) return 3;
  if (!finished((s) => s.role === "writer")) return 4;
  return 5;
}

/** Every employee task re-checks its records before the report: adds an analyst "Verify" step before the first writer when the plan has none. */
export function withVerifyStep<T extends { id: string; role: string; title: string; brief: string; status: string; attempts: number }>(plan: T[]): T[] {
  if (plan.some((s) => s.role === "analyst" && /^verify/i.test(s.title))) return plan;
  const at = plan.findIndex((s) => s.role === "writer" || s.role === "reviewer");
  const step = { id: "sv", role: "analyst", title: "Verify: cross-check every record", brief: "Re-check every ID, figure, price, date and name in the notes against its source; list each as verified (with source), single-source, or not verified, and list what is missing.", status: "pending", attempts: 0 } as T;
  return at < 0 ? [...plan, step] : [...plan.slice(0, at), step, ...plan.slice(at)];
}

/** Prompt for filling in a missing approval queue from the finished report. */
export const QUEUE_PROMPT = `You prepare the approval queue for an AURA MAX digital employee report. From the REPORT, list the account-changing actions the user may now approve (website steps for AURA's Web Operator, emails, and decisions only the user can make). Reply with ONLY the lines, at most 6, in exactly these forms:
- WEB: <one complete instruction naming the website and the exact data to enter>
- EMAIL: <recipient address that appears in the report or goal> | <subject> | <body, write \\n for new lines>
- DECIDE: <a decision only the user can make>
Reply NONE when nothing needs approval.`;

/** Readable task name for lists and alerts: "[Employee: support] …Task: x" → "Customer Support · x". */
export function employeeLabel(goal: string): string {
  const e = employeeOf(goal);
  if (!e) return goal;
  const task = goal.match(/Task:\s*([\s\S]*)$/i)?.[1]?.trim() || goal.replace(/^\s*\[[^\]]*\]\s*/, "");
  return `${e.title} · ${task}`;
}
