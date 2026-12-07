import { describe, it, expect } from "vitest";
import { VOICE_LANGUAGE_CODES, VOICE_LANGUAGE_RULE, VOICE_SILENCE_RULE, VOICE_STYLE_RULE, VOICE_DECODER_CONTEXT, deepgramLanguageHints, speechLocaleFor, englishVoiceCanSay } from "./voiceLanguage";
import { LIVE_TRANSCRIPTION_LANGS, buildLiveInstruction } from "./auraLivePrompt";

const live = () => buildLiveInstruction({ personaLabel: "AURA", personality: "", userName: "", memories: [], customInstructions: "", history: [] });

describe("one voice language policy across Live, Voice Chat and voice typing", () => {
  it("Live listens for exactly the policy languages", () => {
    expect(LIVE_TRANSCRIPTION_LANGS).toEqual(VOICE_LANGUAGE_CODES);
    expect(VOICE_LANGUAGE_CODES).toEqual(["en-IN", "te-IN"]);
  });
  it("the backup speech engine gets the same languages as hints", () => {
    expect(deepgramLanguageHints()).toBe("language_hint=en&language_hint=te");
    expect(VOICE_DECODER_CONTEXT).toMatch(/Telugu/);
    expect(VOICE_DECODER_CONTEXT).toMatch(/English/);
    expect(VOICE_DECODER_CONTEXT).not.toMatch(/Hindi/);
  });
  it("Live's instructions contain the shared rules verbatim, so the paths cannot drift apart", () => {
    const text = live();
    expect(text).toContain(VOICE_LANGUAGE_RULE);
    expect(text).toContain(VOICE_SILENCE_RULE);
    expect(text).toContain(VOICE_STYLE_RULE);
  });
  it("no rule invites a switch to an unsupported language on its own", () => {
    // Regression: the old Live prompt said "Hindi, Tamil … gets that language" while transcription
    // decoded only Telugu/English, so unclear audio could flip the reply to Hindi.
    expect(live()).not.toMatch(/Hindi[^.]*gets that language/);
    expect(VOICE_LANGUAGE_RULE).toMatch(/Never switch to Hindi/);
    expect(VOICE_LANGUAGE_RULE).toMatch(/clearly asks for it by name/);
  });
  it("reply length follows the question in every voice path, not a fixed word cap", () => {
    expect(VOICE_STYLE_RULE).toMatch(/Let the question decide the length/);
    expect(VOICE_STYLE_RULE).not.toMatch(/\d+\s*words/);
  });
});

describe("spoken replies use a voice that can say them", () => {
  it.each([
    ["నమస్తే, ఎలా ఉన్నారు?", "te-IN"],
    ["Hello, how are you?", "en-IN"],
    ["Meeru ela unnaru? Nenu bagunnanu", "en-IN"],
    ["Python lo loop ఎలా రాయాలి", "te-IN"],
  ])("%s → %s", (text, locale) => {
    expect(speechLocaleFor(text)).toBe(locale);
  });
  it("an English-only voice is used only for Latin-script text", () => {
    expect(englishVoiceCanSay("Café prices rose 5% today!")).toBe(true);
    expect(englishVoiceCanSay("Telugu lo cheppu")).toBe(true);
    expect(englishVoiceCanSay("తెలుగులో చెప్పు")).toBe(false);
    expect(englishVoiceCanSay("नमस्ते")).toBe(false);
  });
});
