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
  if (/\b(build|code|app|calculator|program|script|function|api)\b|యాప్|కోడ్/i.test(query)) return false;
  if (/\b(explain|how does|how do|what is|structure|diagram|anatomy|mechanism|works?|cycle|experiment)\b[\s\S]{0,80}\b(atom|quantum|cell|heart|brain|dna|photosynthesis|solar system|black hole|galaxy|volcano|engine|circuit|wave|light|magnet|eye|lung|kidney|planet|star|earthquake|rainbow|eclipse|electron|molecule|plant|animal|monument|temple|fort)s?\b|(?:అణు|అణువు|క్వాంటం|కణం|గుండె|మెదడు|కిరణజన్య|సౌర\s*కుటుంబం|బ్లాక్\s*హోల్|అగ్నిపర్వత|ఇంజిన్|తరంగ|కాంతి|కన్ను|ఊపిరితిత్తు|గ్రహణం|ఎలక్ట్రాన్).*(?:వివరించు|ఎలా|ఏమిటి|అంటే|గురించి|నిర్మాణం)/i.test(query)) return true;
  if (/\b(write|translate|rewrite|summari[sz]e|email|letter|essay|poem|story|advice|should i|tips|improve|fix|debug|price|stock|calculate|solve|percent|formula|meaning of the word|synonym|grammar|opinion|feel|sad|stress)\b|అనువదించు|రాయి|రాసి|సలహా|లెక్క|ధర|బాధ/i.test(query) || /\d\s*[-+*/x×÷%^=]\s*\d|\d\s*%/.test(query)) return false;
  // ChatGPT-style decision: explaining or introducing a concrete subject (place, person, animal, object, science concept, event) gets inline reference pictures.
  if (/\b(explain|describe|tell me about|what (?:is|are|was|were)|who (?:is|was)|history of|how (?:does|do|is|are)|types of|parts of|anatomy|structure|diagram|life cycle|working of)\b|వివరించు|వివరించండి|గురించి\s*(?:చెప్పు|చెప్పండి|తెలుసుకో)|అంటే\s*ఏమిటి|ఏమిటి|ఎవరు|చరిత్ర|నిర్మాణం|ఎలా\s*పని|రకాలు|భాగాలు|gurinchi|vivarinchu|ante enti/i.test(query) && query.trim().length <= 400) return true;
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
    if (pictures.length === 4) break;
  }
  return pictures;
}