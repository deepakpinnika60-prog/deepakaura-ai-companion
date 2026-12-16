import { languageIssue } from "./replyChecks";

const letterCount = (text: string) => (text.match(/[\p{L}\p{M}]/gu) ?? []).length;

/**
 * Bounded language check for a live stream. The opening of the reply (about a sentence) is held
 * back; if it is clearly in the wrong script for this conversation, that attempt is dropped before
 * the user sees it and the answer is generated once more with an explicit language correction.
 * Everything after the opening streams untouched, in order, and nothing is emitted twice. A reply
 * that opens with code, or is shorter than the held opening, is never judged.
 */
export async function* languageGated(
  start: (correction?: string) => AsyncGenerator<string>,
  expected: string,
  opts: { hold?: number; onRetry?: () => void } = {},
): AsyncGenerator<string> {
  const hold = opts.hold ?? 120;
  let held = "";
  let released = false;
  let retry = false;
  try {
    for await (const chunk of start()) {
      if (released) { yield chunk; continue; }
      held += chunk;
      if (/^\s*```/.test(held)) { released = true; yield held; continue; }
      if (letterCount(held) < hold) continue;
      if (languageIssue(expected, held, hold)) { retry = true; break; }
      released = true;
      yield held;
    }
  } catch (error) {
    // Text already received is still shown; the caller reports the interruption.
    if (!released && held) yield held;
    throw error;
  }
  if (!retry) { if (!released && held) yield held; return; }
  opts.onRetry?.();
  yield* start(`LANGUAGE CORRECTION: the previous attempt was written in the wrong language or script and was discarded. Write the whole reply in ${expected}. Keep code, names and technical terms as they are.`);
}
