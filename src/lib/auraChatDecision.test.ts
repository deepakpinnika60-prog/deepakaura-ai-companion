import { describe, expect, it, vi } from 'vitest';
import { decideChatActions, parseChatDecision } from './auraChatDecision.server';
import { providerTokenBudget } from './chatFoundations';
import { reconcileMemories } from './memoryGraph';
import { responseDepth, suggestedFollowups } from './chatQuality';
const answer = JSON.stringify({ research: true, pictures: true, subject: 'Saturn' });
describe('chat decisions, consent and fail-safe defaults', () => {
  it.each(['hello friend', 'naku tired ga undi', 'मुझे थोड़ा आराम चाहिए', 'I am unsure about my future', 'I feel lonely today', 'Naku ivala baadha ga undi', 'I want to compare how I felt yesterday and today'])('does not search after a failed classifier: %s', async query => {
    const result = await decideChatActions({ query, enabled: true, tier: 'lite', signal: new AbortController().signal }, async () => { throw new Error('offline'); });
    expect(result.research).toBe(false); expect(result.pictures).toBe(false);
  });
  it('uses semantic public-topic decisions without passing the whole conversation to search', () => {
    expect(parseChatDecision(answer, 'Explain Saturn', true)).toEqual({research:true,pictures:true,subject:'Saturn'});
  });
  it.each(['oops', '{}', 'null', '{"research":"yes","pictures":true,"subject":"Saturn"}', '{"research":true,"pictures":true,"subject":"my account password"}'])('rejects invalid or private tool plans: %s', raw => {
    expect(parseChatDecision(raw, 'Explain Saturn', true)).toEqual({research:false,pictures:false,subject:''});
  });
  it('exclusion and guest permissions override the model', () => {
    expect(parseChatDecision(answer,'Explain Saturn without pictures',true).pictures).toBe(false);
    expect(parseChatDecision(answer,'Explain Saturn without internet',true).research).toBe(false);
    expect(parseChatDecision(answer,'Explain Saturn',false).pictures).toBe(false);
  });
  it('defaults to text when the model is uncertain', () => {
    expect(parseChatDecision('{"research":false,"pictures":false,"subject":""}', 'unfamiliar request', true)).toEqual({research:false,pictures:false,subject:''});
  });
  it('honors cancellation rather than silently restarting', async () => {
    const ctl = new AbortController();ctl.abort();
    await expect(decideChatActions({query:'Explain Saturn',enabled:true,tier:'lite',signal:ctl.signal},async()=>{throw new Error('cancel');})).rejects.toThrow();
  });
  it('enforces the classifier deadline even if the evaluator ignores its signal', async () => {
    vi.useFakeTimers();
    try {
      const result=decideChatActions({query:'Explain Saturn',enabled:true,tier:'lite',signal:new AbortController().signal},async()=>new Promise<string>(()=>{}));
      await vi.advanceTimersByTimeAsync(4001);
      expect(await result).toEqual({research:false,pictures:false,subject:''});
    } finally { vi.useRealTimers(); }
  });
  it('caps small-provider output while keeping large coding budgets', () => {
    expect(providerTokenBudget('crowllm','model',8192)).toBe(2048);
    expect(providerTokenBudget('groq','model',8192)).toBe(4096);
    expect(providerTokenBudget('gemini','gemini-2.5-pro',24000)).toBe(24000);
  });
  it('does not turn a long personal message into a report', () => {
    expect(responseDepth('I had a difficult day and want to talk. '.repeat(20))).toBe('balanced');
  });
  it.each(['मुझे इस विषय के बारे में बताओ', 'இந்த விஷயத்தை விளக்குங்கள்', 'ಈ ವಿಷಯವನ್ನು ವಿವರಿಸಿ'])('does not offer English followups in another script: %s', query => {
    expect(suggestedFollowups(query,'general').join(" ")).not.toMatch(/[A-Za-z]/);
  });
  it('keeps the latest dated explicit relation regardless of array order, preserving unrelated facts', () => {
    const old='[preference] [relation: user | reply language | English] (2026-01-01)';
    const current='[preference] [relation: user | reply language | Telugu] (2026-12-01)';
    const fact='[episode] visited Delhi';
    expect(reconcileMemories([current,old,fact])).toEqual([current,fact]);
    expect(reconcileMemories([old,current,fact])).toEqual([current,fact]);
    expect(reconcileMemories(['[preference] likes tea','[preference] likes coffee'])).toHaveLength(2);
  });
});

describe("Brain V2 authority", () => {
  it("skips the provider classifier for confident conversation/code/math intents", async () => {
    let called = 0;
    const evaluate = async () => { called++; return '{"research":true,"pictures":true,"subject":"x"}'; };
    for (const brainIntent of ["conversation", "code", "math", "identity"]) {
      const d = await decideChatActions({ query: "write a python function to reverse a list", enabled: true, tier: "lite", signal: new AbortController().signal, brainIntent }, evaluate);
      expect(d.research).toBe(false);
    }
    expect(called).toBe(0);
  });
});
