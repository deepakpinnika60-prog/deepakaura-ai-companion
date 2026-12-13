import { afterEach, describe, expect, it, vi } from 'vitest';
import { completeAuraText } from './auraTextCompletion.server';
const mocks = vi.hoisted(() => ({ draft: 'A natural answer', failure: false, call: vi.fn() }));
vi.mock('./auraFleet.server', () => ({ classifyTask: () => 'telugu', fleetStream: async function* (opts: { onModel: (info: { provider: string; model: string }) => void }) {
  mocks.call(opts); opts.onModel({ provider: 'test-provider', model: 'test-model' });
  if (mocks.draft) yield mocks.draft;
  if (mocks.failure) throw new Error('incomplete response');
} }));
afterEach(() => { mocks.call.mockClear(); mocks.draft='A natural answer'; mocks.failure=false; });
const options = () => ({ messages: [{ role: 'user', content: 'Nenu happy ga unna bro' }], signal: new AbortController().signal, tier: 'lite' as const, maxTokens: 4096 });
describe('shared text completion', () => {
  it('keeps inferred language/task and tier isolated on non-streaming replies', async () => {
    const result=await completeAuraText(options());
    expect(mocks.call.mock.calls[0]?.[0]).toMatchObject({ tier: 'lite', task: 'telugu', maxTokens: 4096 });
    expect(result).toEqual({ content: 'A natural answer', provider: 'test-provider', model: 'test-model', truncated: false });
  });
  it('keeps explicit app work on the dedicated coding task', async () => {
    await completeAuraText({ ...options(), appBuild: true, tier: 'ultra', maxTokens: 24000 });
    expect(mocks.call.mock.calls[0]?.[0]).toMatchObject({ tier: 'ultra', task: 'code', maxTokens: 24000 });
  });
  it('does not mark empty or interrupted output complete', async () => {
    mocks.draft=''; await expect(completeAuraText(options())).rejects.toThrow('empty');
    mocks.draft='partial'; mocks.failure=true; await expect(completeAuraText(options())).rejects.toThrow('incomplete');
  });
  it('rejects excessive output rather than reporting it complete', async () => {
    mocks.draft='x'.repeat(70_000);
    await expect(completeAuraText(options())).rejects.toThrow('output limit');
  });
});