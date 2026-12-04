import { wantsLivePage } from "./chatIntent";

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
  if (wantsLivePage(query) || requestsImageGeneration(query) || /\b(no images|without images|text only)\b|బొమ్మలు\s*వద్దు|చిత్రాలు\s*వద్దు/i.test(query)) return false;
  return /\b(photo(?:s)?|picture(?:s)?|images?|what.*look like|show.*(?:planet|animal|landmark)|(?:tell|explain).*\b(?:planet|animal|monument|landmark))\b|చిత్రం|చిత్రాలు|ఫోటో|బొమ్మ|ఎలా\s*ఉంటుంది|(?:గ్రహం|జంతువు|కట్టడం).*గురించి/i.test(query);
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
    if (pictures.length === 3) break;
  }
  return pictures;
}