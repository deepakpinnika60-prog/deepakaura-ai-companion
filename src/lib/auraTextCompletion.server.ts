import { classifyTask, fleetStream, type FleetMsg } from './auraFleet.server';
import { answerCharacterLimit, appendAnswer } from './auraOutputBudget';

/** Non-streaming text shares the same task/key isolation and completion contract. */
export async function completeAuraText(opts: { messages: FleetMsg[]; signal: AbortSignal; tier: 'lite' | 'ultra'; maxTokens: number; appBuild?: boolean }) {
  let content = '', provider = '', model = '';
  for await (const part of fleetStream({ ...opts, task: opts.appBuild ? 'code' : classifyTask(opts.messages), onModel: info => { provider = info.provider; model = info.model; } })) content = appendAnswer(content, part, answerCharacterLimit(opts.maxTokens));
  opts.signal.throwIfAborted();
  if (!content.trim()) throw new Error('The AI service returned an empty answer.');
  return { content, provider, model, truncated: false };
}