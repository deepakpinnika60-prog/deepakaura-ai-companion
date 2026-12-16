import { classifyTask, fleetStream, type FleetMsg, type Task } from './auraFleet.server';
import { answerCharacterLimit, appendAnswer } from './auraOutputBudget';

/** Non-streaming text shares the same task/key isolation and completion contract. */
export async function completeAuraText(opts: { messages: FleetMsg[]; signal: AbortSignal; tier: 'lite' | 'ultra'; maxTokens: number; appBuild?: boolean; /** The turn plan's provider task, so JSON and streaming use the same model ladder. */ task?: Task; thinking?: boolean; /** Reasoning setting and level from the turn plan. */ effort?: "low" | "medium" | "high"; level?: number }) {
  let content = '', provider = '', model = '', fallback = false;
  for await (const part of fleetStream({ messages: opts.messages, signal: opts.signal, tier: opts.tier, maxTokens: opts.maxTokens, ...(opts.thinking ? { thinking: true } : {}), ...(opts.effort ? { effort: opts.effort } : {}), ...(opts.level ? { level: opts.level } : {}), task: opts.appBuild ? 'code' : opts.task ?? classifyTask(opts.messages), onModel: info => { provider = info.provider; model = info.model; fallback = info.fallback; } })) content = appendAnswer(content, part, answerCharacterLimit(opts.maxTokens));
  opts.signal.throwIfAborted();
  if (!content.trim()) throw new Error('The AI service returned an empty answer.');
  return { content, provider, model, fallback, truncated: false };
}