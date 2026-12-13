import { wantsLivePage } from "./chatIntent";
import { excludesAnswerPictures, isTextComposition } from "./auraRequestPolicy";

export type WebPicture = { url: string; description: string };

export function visualSearchQuery(query: string): string {
  if (/\b(astrology|horoscope|zodiac)\b|జ్యోతిష|రాశి|జాతక/i.test(query)) return query;
  if (/\b(planet|saturn|jupiter|mars|astronomy)\b|గ్రహం|అంతరిక్ష/i.test(query)) return `${query.slice(0, 260)} astronomy scientific facts NASA -astrology -horoscope`;
  return query;
}

export function requestsImageGeneration(query: string): boolean {
  if (/\b(?:do not|don't|never)\s+(?:generate|create|draw)\b|(?:జనరేట్|సృష్టించు|గీయి)\s*(?:చేయవద్దు|వద్దు)|జనరేట్\s*చేయవద్దు/i.test(query)) return false;
  return /\b(generate|create|make|draw|render|design|paint|sketch|geeyi|geyyi|banao)\b|గీయి|గీయండి|సృష్టించు|జనరేట్|బనाओ/i.test(query);
}

/** Only public visual topics, never generated artwork or interactive app requests. */
export function wantsWebPictures(query: string): boolean {
  if (wantsLivePage(query) || requestsImageGeneration(query) || excludesAnswerPictures(query) || isTextComposition(query)) return false;
  if (/\b(build|code|app|calculator|program|script|function|api)\b|యాప్|కోడ్/i.test(query)) return false;
  if (/\b(write|translate|rewrite|summari[sz]e|email|letter|essay|poem|story|advice|should i|tips|improve|fix|debug|price|stock|calculate|solve|percent|formula|meaning of the word|synonym|grammar|opinion|feel|sad|stress)\b|అనువదించు|రాయి|రాసి|సలహా|లెక్క|ధర|బాధ/i.test(query) || /\d\s*[-+*/x×÷%^=]\s*\d|\d\s*%/.test(query)) return false;
  const q = query.trim();
  // Reverse filter (ChatGPT-style): greetings, small talk and questions about the assistant or the user get no pictures.
  if (!q || q.length > 400 || /^(hi|hii+|hello|hey|yo|thanks?|thank you|ok(ay)?|bye|good (morning|night|evening)|namaste|నమస్తే|హాయ్|థాంక్స్)\b[\s!.?]*$/i.test(q)) return false;
  if (/\b(how are you|who are you|your name|about you|about me|my (?:name|life|day)|i am|i'm|can you|will you|are you)\b|నువ్వు\s*ఎవరు|నీ\s*పేరు|ఎలా\s*ఉన్నావ్/i.test(q)) return false;
  // Any remaining real-world subject (object, place, person, animal, concept, event) gets visual grounding — no topic lists.
  // Optional pictures need an actual descriptive request, not any three-letter utterance.
  return /\b(explain|describe|what is|who was|who is|tell.*about|show|find)\b|గురించి|వివరించు|చరిత్ర|ఫోటో|చిత్రం/u.test(q.toLowerCase());
}

export function parseWebPictures(value: unknown): WebPicture[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const pictures: WebPicture[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    if (typeof record["url"] !== "string" || typeof record["description"] !== "string" || !record["description"].trim()) continue;
    try {
      const url = new URL(record["url"]);
      if (url.protocol !== "https:" || url.username || url.password || seen.has(url.href)) continue;
      seen.add(url.href);
      pictures.push({ url: url.href, description: record["description"].slice(0, 300) });
    } catch { continue; }
    if (pictures.length === 4) break;
  }
  return pictures;
}