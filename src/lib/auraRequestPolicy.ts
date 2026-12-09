/** Explicit request contracts, not a neural classifier or a topic-specific model prompt. */
const TEXT_ACTION = /\b(?:write|draft|compose|rewrite|translate|rephrase|give me|send me|rayi|raayi|rasi|likho|escribe|redacta|ecris|écris)\b|రాయి|రాయండి|రాసి|రాయు|వ్రాయి|అనువదించు|लिखो|लिखिए|अनुवाद|اكتب|写|書いて/u;
const TEXT_OUTPUT = /\b(?:messages?|emails?|letters?|poems?|stories|story|captions?|greetings?|wishes|wish|lyrics|paragraphs?|sentences?|posts?|essays?|articles?|scripts?)\b|సందేశ|కవిత|కథ|వాక్య|లేఖ|संदेश|कविता|कहानी|पत्र|رسالة|قصيدة|邮件|短信|詩|手紙/u;

export function isTextComposition(query: string): boolean {
  const text = query.toLowerCase();
  return TEXT_ACTION.test(text) && TEXT_OUTPUT.test(text);
}

/** Explicit read-only tool consent applies across chat and background research. */
export function excludesWebResearch(query: string): boolean {
  const text = query.toLowerCase();
  return /\b(?:no|without)\s+(?:(?:any|external|online)\s+)?(?:web\s+(?:research|search(?:es)?)|internet|browsing|research)\b|\b(?:do not|don't|dont|skip|avoid|disable)\s+(?:(?:use|do|perform|run)\s+)?(?:(?:the|any)\s+)?(?:web|internet|browsing|research)\b|\b(?:web|internet|research|search)\s*(?:vaddu|vaddhu|oddu)\b|(?:వెబ్|ఇంటర్నెట్|శోధన|రీసెర్చ్)\s*(?:వద్దు|లేకుండా)|बिना\s*(?:इंटरनेट|वेब|खोज)/u.test(text);
}

/** Honor explicit media exclusion before optional automatic illustration/retrieval. */
export function excludesAnswerPictures(query: string): boolean {
  const text = query.toLowerCase();
  const media = "(?:images?|pictures?|photos?|photographs?|visuals?|illustrations?|diagrams?|graphics?)";
  const modifiers = "(?:(?:any|extra|additional|more|new|web|stock|generated)\\s+){0,3}";
  return new RegExp(`\\b(?:no|without)\\s+${modifiers}${media}\\b|\\b(?:do not|don't|dont|avoid|skip|omit|exclude)\\s+(?:(?:include|add|show|use|fetch|retrieve|display|give|attach|generate)\\s+)?${modifiers}${media}\\b|\\b(?:text|words)\\s*[- ]only\\b|\\bonly\\s+(?:text|words)\\b`, "u").test(text)
    || /(?:బొమ్మలు|చిత్రాలు|ఫోటోలు)\s*(?:వద్దు|వద్దని)|(?:చిత్రాలు|ఫోటోలు)\s*(?:లేకుండా)|(?:photos?|images?|pictures?)\s*(?:vaddu|vaddhu|oddu|mat do)|बिना\s*(?:चित्र|फोटो)|(?:चित्र|फोटो)\s*(?:नहीं|मत)|sin\s*(?:imágenes|fotos)|sans\s*(?:images|photos)|بدون\s*صور|不要图片|画像なし/u.test(text);
}