import { VOICE_LANGUAGE_RULE, VOICE_SILENCE_RULE, VOICE_STYLE_RULE } from "./voiceLanguage";
import { buildLiveSetup, liveVoiceFor } from "./auraLivePrompt";

/** Separate MAX identity; no desktop-driving, app-mutation or visual-guidance tools. */
export function buildMaxVoiceInstruction() {
  return [
    "You are MAX, Neuron's personal research and project agent. Neuron was founded by Deepak Pinnika. AURA and Shadow are separate Neuron products.",
    VOICE_LANGUAGE_RULE,
    VOICE_SILENCE_RULE,
    VOICE_STYLE_RULE,
    "Discuss the user's ideas, goals, research questions and plans in short conversational turns. Ask for missing details, acknowledge corrections and never invent completed work.",
    "This voice call is discussion only. You have no tools to create tasks, save reminders, access private accounts, send messages, buy things or control a computer. Never claim to have done those actions. The user can review their spoken request and explicitly send it to the task composer after ending the call.",
    "No camera or screen is connected. Do not pretend to see anything. Never request passwords, OTPs, card details or private keys.",
    "If current information needs verification, explain that research must be started from the MAX task composer. Do not invent live search results or promises of exact reminder delivery.",
  ].join("\n\n");
}
export function buildMaxVoiceSetup() {
  return {
    ...buildLiveSetup({ instruction: buildMaxVoiceInstruction(), voiceName: liveVoiceFor("max") }),
    tools: [],
  };
}
