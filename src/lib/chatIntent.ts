/** Browser-safe intent decisions shared by routing and answer generation. */
const VISUAL = /\b(calculator|calci|quiz|budget\s*splitter|expense\s*splitter|game|timer|widget|dashboard|website|web\s*app|app|interactive\s*tool|landing\s*page|portfolio|todo\s*app|notes?\s*board|stopwatch|clock)\b|కాలిక్యులేటర్|క్యాలిక్యులేటర్|క్విజ్|గేమ్|టైమర్|వెబ్‌సైట్|యాప్|నోట్స్\s*బోర్డ్|బడ్జెట్\s*స్ప్లిటర్/i;
const BUILD = /\b(build|create|make|develop|implement|design|generate|working|interactive|clickable|playable|chey(?:i|andi)?|chesi|rayi|ivvu|kavali|kaavali|tayaru|tayaaru)\b|చేయి|చెయ్యి|చేసి|చేయండి|చెయ్యండి|తయారు|నిర్మించు|కావాలి|రాయి|ఇవ్వు/i;
const DISCUSS = /\b(what (?:is|are)|how (?:does|do)|explain|describe|define|meaning|translate|recommend|which|why|gurinchi|ante enti|ela pani)\b|అంటే|గురించి|వివరించు|ఎలా\s*పని|ఏది\s*మంచి/i;
const CHAT_QUIZ = /\b(quiz me|ask me|one (?:question )?at a time|in chat|text only)\b|ఒక్కో\s*ప్రశ్న|నన్ను\s*ప్రశ్న|చాట్‌లో|టెక్స్ట్‌లో/i;
const OTHER_LANGUAGE = /\b(python|java|c\+\+|c#|golang|rust|kotlin|swift|tkinter|cli|terminal|console)\b/i;

export function wantsLivePage(question: string): boolean {
  if (!VISUAL.test(question) || OTHER_LANGUAGE.test(question) || CHAT_QUIZ.test(question)) return false;
  if (/\b(no (?:app|canvas|code)|without (?:code|canvas)|explanation only|just explain)\b|యాప్\s*వద్దు|కోడ్\s*వద్దు|వివరణ\s*మాత్రమే/i.test(question)) return false;
  // "Give an explanation of this app" is not a request to implement it.
  if (DISCUSS.test(question) && !/\b(build|create|make|develop|implement|working|interactive|playable|tayaru|tayaaru)\b|తయారు|నిర్మించు|పనిచేసే/i.test(question)) return false;
  if (BUILD.test(question)) return true;
  // A bare object name is not permission to turn a discussion into an app.
  return !DISCUSS.test(question) && /\b(?:app|tool|interactive|playable)\b|యాప్|టూల్/i.test(question);
}

/** Reject text-only output for explicit builds; syntax checks alone accept prose. */
export function livePageIssues(question: string, answer: string): string[] {
  if (!wantsLivePage(question)) return [];
  const html = [...answer.matchAll(/```html(?:[ \t]+[^\n]*)?\n([\s\S]*?)```/gi)];
  if (html.length !== 1) return ["Explicit interactive build requires exactly one complete HTML artifact, not a description."];
  if (!/<(?:button|input|select|textarea|canvas|svg)\b/i.test(html[0]?.[1] ?? "")) return ["Interactive HTML artifact has no requested controls or interactive surface."];
  return [];
}

export function wantsDataExecution(question: string): boolean {
  if (wantsLivePage(question)) return false;
  return /\b(run python|use python|plot|data visuali[sz]ation|matplotlib|seaborn)\b|పైథాన్.*(?:రన్|వాడు)|(?:డేటా|గణాంకాల).*విశ్లేష|గ్రాఫ్.*(?:గీయి|చూపించు)/i.test(question);
}

/** Spend a second model call only on difficult reasoning or detected defects. */
export function needsAnswerReview(question: string, task: string, thinking: boolean, issues: string[]): boolean {
  if (thinking || issues.length > 0) return true;
  return task === "reasoning" && /\b(prove|proof|derive|integral|probability|logic puzzle|multi.step|algorithm correctness)\b|నిరూపించు|సంభావ్యత|లాజిక్\s*పజిల్/i.test(question);
}

export const CANVAS_DIRECTIVE = "OUTPUT DECISION: This is an explicit interactive-build request. Return ONE complete self-contained ```html filename.html fence and at most one short sentence. The chat shows the app automatically as a tappable card that opens and runs it, so never tell the user to copy the code, save it as a file, use Notepad or open it in a browser. Implement the requested controls and real behavior, not a description, checklist, static mockup or aura-ui substitute. No external scripts and no network requests from code (pictures and Google Fonts are the only outside resources); handle empty/invalid inputs and phone-sized screens. Apps can be saved to My Apps and opened in a dedicated runner. Use localStorage.getItem/setItem with JSON for user-created data and settings; the runner provides isolated per-app storage. Catch storage/parse errors and never store secrets. Preserve the same storage keys and data schema when revising, and migrate old values without deleting them. Do not require fetch, cookies, IndexedDB, external imports, real account connections or server APIs in generated apps. Preserve earlier artifact requirements when revising. Never claim deployment, account access or successful execution without tool evidence.";