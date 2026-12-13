/** Local memory ceiling even when an upstream ignores its token request.
 * UTF-16 character counts deliberately allow non-English output headroom.
 */
export function answerCharacterLimit(maxTokens: number): number {
  const tokens = Number.isFinite(maxTokens) ? Math.max(1, maxTokens) : 4096;
  return Math.min(384_000, Math.max(4096, Math.ceil(tokens * 16)));
}

export function appendAnswer(current: string, part: string, limit: number): string {
  if (current.length + part.length > limit) throw new Error("The AI response exceeded its safe output limit and is incomplete.");
  return current + part;
}